const { Pool, types } = require('pg');
const config = require('./config');

// NUMERIC -> number (valores em Kz cabem em double sem perda prática)
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

/**
 * Configuração de ligação compatível com Neon (Postgres serverless) e com Postgres local.
 * - SSL é activado automaticamente para hosts remotos / sslmode=require (ou DATABASE_SSL=true).
 * - O parâmetro sslmode é retirado da URL para o driver não emitir avisos de depreciação.
 */
function buildPoolConfig() {
  let url = config.databaseUrl;
  let ssl = config.databaseSsl;
  try {
    const u = new URL(url);
    const mode = u.searchParams.get('sslmode');
    const local = ['localhost', '127.0.0.1', '::1', 'db', 'postgres'].includes(u.hostname);
    if (ssl === undefined) ssl = (!!mode && mode !== 'disable') || !local;
    ['sslmode', 'channel_binding', 'uselibpqcompat'].forEach((p) => u.searchParams.delete(p));
    url = u.toString();
  } catch { /* URL inválida: deixa o driver reportar o erro */ }
  return {
    connectionString: url,
    ssl: ssl ? { rejectUnauthorized: true } : false,
    max: config.dbPoolMax,
    // Neon fecha ligações inactivas e pode demorar 1-3 s a "acordar": timeouts generosos, ligações curtas.
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 20_000,
    keepAlive: true,
    allowExitOnIdle: false,
  };
}

const pool = new Pool(buildPoolConfig());
// Sem isto, uma ligação inactiva terminada pelo servidor (comum no Neon) derrubava o processo.
pool.on('error', (err) => console.error('[db] ligação inactiva terminada:', err.message));

const TRANSIENT = ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE', '57P01', '57P03', '08006', '08001', '08003'];
const isTransient = (e) => TRANSIENT.includes(e?.code) || /Connection terminated|timeout exceeded when trying to connect/i.test(e?.message || '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Obtém uma ligação; repete uma vez se a base estiver a acordar (Neon) – seguro, pois ainda nada foi enviado. */
async function ligar() {
  try {
    return await pool.connect();
  } catch (e) {
    if (!isTransient(e)) throw e;
    await sleep(500);
    return pool.connect();
  }
}

/** Consulta simples. */
async function query(text, params) {
  const client = await ligar();
  try {
    const r = await client.query(text, params);
    client.release();
    return r;
  } catch (e) {
    client.release(isTransient(e) ? e : undefined); // destrói ligações partidas em vez de as devolver ao pool
    throw e;
  }
}

/** Executa fn(client) numa transacção. */
async function tx(fn) {
  const client = await ligar();
  let broken;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    if (isTransient(err)) broken = err;
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    client.release(broken);
  }
}

module.exports = { pool, query, tx };
