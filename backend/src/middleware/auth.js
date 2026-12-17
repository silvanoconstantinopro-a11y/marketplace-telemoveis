const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');
const { HttpError, wrap } = require('../utils/http');

const signAccess = (u) => jwt.sign({ sub: u.id, papel: u.papel }, config.jwtSecret, { expiresIn: config.accessTtl });
const signRefresh = (u) => jwt.sign({ sub: u.id, t: 'r' }, config.jwtRefreshSecret, { expiresIn: config.refreshTtl });

async function resolveUser(req, required) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) {
    if (required) throw new HttpError(401, 'Sessão não iniciada.');
    return;
  }
  let payload;
  try { payload = jwt.verify(token, config.jwtSecret); }
  catch { if (required) throw new HttpError(401, 'Sessão expirada. Inicie sessão novamente.'); return; }
  const r = await query(`SELECT id,nome,email,telefone,papel,ativo FROM usuarios WHERE id=$1`, [payload.sub]);
  const u = r.rows[0];
  if (!u || !u.ativo) throw new HttpError(401, 'Conta inexistente ou desactivada.');
  req.user = u;
}

const authenticate = wrap(async (req, _res, next) => { await resolveUser(req, true); next(); });
const optionalAuth = wrap(async (req, _res, next) => { await resolveUser(req, false); next(); });

const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.papel) ? next() : next(new HttpError(403, 'Sem permissão para esta operação.'));

/** Carrega a loja do utilizador (papel loja) em req.loja. */
const loadLoja = wrap(async (req, _res, next) => {
  const r = await query(`SELECT * FROM lojas WHERE usuario_id=$1`, [req.user.id]);
  if (!r.rows[0]) throw new HttpError(404, 'Loja não encontrada para este utilizador.');
  req.loja = r.rows[0];
  next();
});
const requireLojaAprovada = (req, _res, next) =>
  req.loja.estado === 'aprovada' ? next()
    : next(new HttpError(403, `A loja está "${req.loja.estado}". Só lojas aprovadas podem realizar esta operação.`));

module.exports = { signAccess, signRefresh, authenticate, optionalAuth, requireRole, loadLoja, requireLojaAprovada };
