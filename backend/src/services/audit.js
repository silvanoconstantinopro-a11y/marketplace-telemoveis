const { query } = require('../db');

/** Regista acção sensível. client opcional (transacção). Nunca falha a operação principal. */
async function audit(req, acao, entidade, entidadeId, detalhes, client) {
  try {
    await (client || { query }).query(
      `INSERT INTO auditoria(usuario_id,acao,entidade,entidade_id,detalhes,ip) VALUES($1,$2,$3,$4,$5,$6)`,
      [req?.user?.id || null, acao, entidade, entidadeId == null ? null : String(entidadeId),
        detalhes ? JSON.stringify(detalhes) : null, req?.ip || null]);
  } catch (e) { console.error('auditoria falhou', e.message); }
}

async function notify(client, usuarioId, titulo, mensagem, tipo, referenciaId) {
  await (client || { query }).query(
    `INSERT INTO notificacoes(usuario_id,titulo,mensagem,tipo,referencia_id) VALUES($1,$2,$3,$4,$5)`,
    [usuarioId, titulo, mensagem, tipo || null, referenciaId || null]);
}
async function notifyAdmins(client, titulo, mensagem, tipo, referenciaId) {
  const r = await (client || { query }).query(`SELECT id FROM usuarios WHERE papel='admin' AND ativo`);
  for (const u of r.rows) await notify(client, u.id, titulo, mensagem, tipo, referenciaId);
}
module.exports = { audit, notify, notifyAdmins };
