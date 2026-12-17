const router = require('express').Router();
const multer = require('multer');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { HttpError, wrap } = require('../utils/http');

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };

/** Confere o conteúdo real do ficheiro (não só o tipo declarado pelo cliente). */
function tipoReal(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.slice(0, 4).toString() === '%PDF') return 'application/pdf';
  return null;
}

const mk = (maxMb, allowed) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (allowed.includes(file.mimetype) ? cb(null, true)
    : cb(new HttpError(400, `Formato não suportado. Use ${allowed.map((m) => EXT[m].slice(1).toUpperCase()).join(', ')}.`))),
});
const IMGS = ['image/jpeg', 'image/png', 'image/webp'];
const upload = mk(8, [...IMGS, 'application/pdf']);
const publicUpload = mk(5, IMGS);

async function guardar(req, res) {
  if (!req.file) throw new HttpError(400, 'Nenhum ficheiro enviado.');
  const mime = tipoReal(req.file.buffer);
  if (!mime || mime !== req.file.mimetype) throw new HttpError(400, 'O conteúdo do ficheiro não corresponde ao formato indicado.');
  const nome = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${EXT[mime]}`;
  await query(`INSERT INTO ficheiros(nome,mime,tamanho,dados,usuario_id) VALUES($1,$2,$3,$4,$5)`,
    [nome, mime, req.file.size, req.file.buffer, req.user?.id || null]);
  res.status(201).json({ url: `/uploads/${nome}`, nome: req.file.originalname });
}

// Lojas e admin enviam ficheiros autenticados; o registo de loja usa /uploads/public (só imagens, com limite).
router.post('/', authenticate, requireRole('loja', 'admin'), upload.single('file'), wrap(guardar));
router.post('/public', rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, message: { erro: 'Limite de envios atingido.' } }),
  publicUpload.single('file'), wrap(guardar));

/** Serve /uploads/<nome> a partir da base de dados (usado em app.js). */
const servir = wrap(async (req, res, next) => {
  const nome = req.params[0];
  if (!/^[A-Za-z0-9._/-]{1,120}$/.test(nome) || nome.includes('..')) return next();
  const meta = (await query(`SELECT mime,tamanho,criado_em FROM ficheiros WHERE nome=$1`, [nome])).rows[0];
  if (!meta) return next(); // pode existir em disco (instalações antigas)
  const etag = `W/"${meta.tamanho}-${new Date(meta.criado_em).getTime()}"`;
  res.set({ 'Content-Type': meta.mime, 'Cache-Control': 'public, max-age=604800', ETag: etag, 'X-Content-Type-Options': 'nosniff' });
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  const f = (await query(`SELECT dados FROM ficheiros WHERE nome=$1`, [nome])).rows[0];
  if (!f) return next();
  res.send(f.dados);
});

module.exports = router;
module.exports.servir = servir;
