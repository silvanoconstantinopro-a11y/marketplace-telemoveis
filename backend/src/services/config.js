const cfg = require('../config');
/** Lê uma configuração da BD (com cache curto) ou devolve o valor por omissão. */
async function getSetting(client, chave, fallback) {
  const r = await client.query(`SELECT valor FROM configuracoes WHERE chave=$1`, [chave]);
  return r.rows[0] ? r.rows[0].valor : fallback;
}
async function reservaMinutos(client) {
  return Number(await getSetting(client, 'reserva_minutos', cfg.reservaMinutos));
}
module.exports = { getSetting, reservaMinutos };
