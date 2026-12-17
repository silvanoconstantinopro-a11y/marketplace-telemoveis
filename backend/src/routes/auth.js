const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const config = require('../config');
const { query, tx } = require('../db');
const { HttpError, wrap, validate } = require('../utils/http');
const { signAccess, signRefresh, authenticate } = require('../middleware/auth');
const { audit, notifyAdmins } = require('../services/audit');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { erro: 'Demasiadas tentativas. Aguarde alguns minutos.' } });

const senha = z.string().min(8, 'A palavra-passe deve ter pelo menos 8 caracteres.').max(72);
const telefone = z.string().trim().regex(/^\+?\d{9,15}$/, 'Telefone inválido (ex.: 923456789).');
const email = z.string().trim().toLowerCase().email('E-mail inválido.');

/** Mensagem clara (e sem esperar pelo erro da base de dados) quando o e-mail já tem conta. */
async function emailLivre(em, client) {
  const r = await (client || { query }).query(`SELECT 1 FROM usuarios WHERE email=$1`, [em]);
  if (r.rows[0]) throw new HttpError(409, 'Este e-mail já está registado. Inicie sessão ou use outro e-mail.');
}

const tokens = (u) => ({
  access_token: signAccess(u), refresh_token: signRefresh(u),
  usuario: { id: u.id, nome: u.nome, email: u.email, telefone: u.telefone, papel: u.papel },
});

router.post('/register', loginLimiter, validate(z.object({ nome: z.string().trim().min(2), email, telefone, senha })),
  wrap(async (req, res) => {
    const { nome, email: em, telefone: tel, senha: pw } = req.body;
    await emailLivre(em);
    const r = await query(
      `INSERT INTO usuarios(nome,email,telefone,senha_hash,papel) VALUES($1,$2,$3,$4,'cliente') RETURNING id,nome,email,telefone,papel`,
      [nome, em, tel, await bcrypt.hash(pw, 10)]);
    res.status(201).json(tokens(r.rows[0]));
  }));

const lojaSchema = z.object({
  nome: z.string().trim().min(2), responsavel: z.string().trim().min(2), nif: z.string().trim().optional().nullable(),
  telefone, email, senha,
  provincia_id: z.coerce.number().int(), municipio_id: z.coerce.number().int(), comuna_id: z.coerce.number().int().optional().nullable(),
  endereco: z.string().trim().min(3), descricao: z.string().trim().optional().nullable(),
  logo_url: z.string().optional().nullable(), foto_url: z.string().optional().nullable(),
  documentos: z.array(z.string()).optional(),
});
router.post('/register-loja', loginLimiter, validate(lojaSchema), wrap(async (req, res) => {
  const b = req.body;
  const out = await tx(async (c) => {
    const m = (await c.query(`SELECT 1 FROM municipios WHERE id=$1 AND provincia_id=$2`, [b.municipio_id, b.provincia_id])).rows[0];
    if (!m) throw new HttpError(400, 'O município não pertence à província indicada.');
    if (b.comuna_id) {
      const cm = (await c.query(`SELECT 1 FROM comunas WHERE id=$1 AND municipio_id=$2`, [b.comuna_id, b.municipio_id])).rows[0];
      if (!cm) throw new HttpError(400, 'A comuna não pertence ao município indicado.');
    }
    await emailLivre(b.email, c);
    const u = (await c.query(
      `INSERT INTO usuarios(nome,email,telefone,senha_hash,papel) VALUES($1,$2,$3,$4,'loja') RETURNING id,nome,email,telefone,papel`,
      [b.responsavel, b.email, b.telefone, await bcrypt.hash(b.senha, 10)])).rows[0];
    const plano = (await c.query(`SELECT id FROM planos WHERE nome='Básico'`)).rows[0];
    const l = (await c.query(
      `INSERT INTO lojas(usuario_id,nome,responsavel,nif,telefone,email,provincia_id,municipio_id,comuna_id,endereco,logo_url,foto_url,descricao,documentos,plano_id)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id,estado`,
      [u.id, b.nome, b.responsavel, b.nif || null, b.telefone, b.email, b.provincia_id, b.municipio_id, b.comuna_id || null,
        b.endereco, b.logo_url || null, b.foto_url || null, b.descricao || null, JSON.stringify(b.documentos || []), plano?.id || null])).rows[0];
    await notifyAdmins(c, 'Nova loja para aprovar', `${b.nome} pediu registo na plataforma.`, 'loja', l.id);
    return { u, l };
  });
  res.status(201).json({ ...tokens(out.u), loja: out.l, mensagem: 'Registo enviado. A loja poderá publicar produtos após aprovação do administrador.' });
}));

router.post('/login', loginLimiter, validate(z.object({ email, senha: z.string().min(1) })), wrap(async (req, res) => {
  const r = await query(`SELECT * FROM usuarios WHERE email=$1`, [req.body.email]);
  const u = r.rows[0];
  if (!u || !(await bcrypt.compare(req.body.senha, u.senha_hash))) throw new HttpError(401, 'E-mail ou palavra-passe incorrectos.');
  if (!u.ativo) throw new HttpError(403, 'Conta desactivada. Contacte o suporte.');
  req.user = u;
  await audit(req, 'login', 'usuario', u.id);
  res.json(tokens(u));
}));

router.post('/refresh', validate(z.object({ refresh_token: z.string() })), wrap(async (req, res) => {
  let p;
  try { p = jwt.verify(req.body.refresh_token, config.jwtRefreshSecret); } catch { throw new HttpError(401, 'Sessão expirada.'); }
  if (p.t !== 'r') throw new HttpError(401, 'Token inválido.');
  const u = (await query(`SELECT id,nome,email,telefone,papel,ativo FROM usuarios WHERE id=$1`, [p.sub])).rows[0];
  if (!u || !u.ativo) throw new HttpError(401, 'Conta inexistente ou desactivada.');
  res.json(tokens(u));
}));

router.get('/me', authenticate, wrap(async (req, res) => {
  const out = { ...req.user };
  if (req.user.papel === 'loja') {
    out.loja = (await query(`SELECT id,nome,estado,motivo_estado,logo_url FROM lojas WHERE usuario_id=$1`, [req.user.id])).rows[0] || null;
  }
  res.json(out);
}));

router.put('/me', authenticate, validate(z.object({ nome: z.string().trim().min(2), telefone })), wrap(async (req, res) => {
  const r = await query(`UPDATE usuarios SET nome=$2, telefone=$3 WHERE id=$1 RETURNING id,nome,email,telefone,papel`, [req.user.id, req.body.nome, req.body.telefone]);
  res.json(r.rows[0]);
}));

router.put('/password', authenticate, validate(z.object({ senha_actual: z.string(), nova_senha: senha })), wrap(async (req, res) => {
  const u = (await query(`SELECT senha_hash FROM usuarios WHERE id=$1`, [req.user.id])).rows[0];
  if (!(await bcrypt.compare(req.body.senha_actual, u.senha_hash))) throw new HttpError(400, 'A palavra-passe actual está incorrecta.');
  await query(`UPDATE usuarios SET senha_hash=$2 WHERE id=$1`, [req.user.id, await bcrypt.hash(req.body.nova_senha, 10)]);
  await audit(req, 'alterar_senha', 'usuario', req.user.id);
  res.json({ ok: true });
}));

module.exports = router;
