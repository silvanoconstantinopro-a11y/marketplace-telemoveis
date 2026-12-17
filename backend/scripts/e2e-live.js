/* Testa o modo PAYMENT_MODE=LIVE com um prestador falso: o pagamento só passa a "pago" após webhook assinado. */
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 4001, MOCK = 4100, SECRET = 'segredo-webhook-teste';
const BASE = `http://localhost:${PORT}/api`;
let passed = 0, failed = 0;
const ok = (c, m) => { c ? passed++ : failed++; console.log(c ? '  ✔' : '  ✘', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, token, headers = {}) {
  const raw = body ? JSON.stringify(body) : undefined;
  const res = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: raw });
  let data = null; try { data = await res.json(); } catch { /* */ }
  return { status: res.status, data };
}

(async () => {
  const charges = [];
  const mock = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { charges.push({ auth: req.headers.authorization, body: JSON.parse(b || '{}') }); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ id: 'TX-123' })); });
  }).listen(MOCK);

  const srv = spawn('node', ['src/server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, PAYMENT_MODE: 'LIVE', PAYMENT_PROVIDER_URL: `http://localhost:${MOCK}`, PAYMENT_PROVIDER_KEY: 'chave-teste', PAYMENT_WEBHOOK_SECRET: SECRET, NODE_ENV: 'development' }, stdio: 'ignore' });
  await sleep(2000);
  try {
    console.log('Modo real (LIVE)');
    ok((await api('GET', '/health')).data.pagamentos === 'LIVE', 'servidor em modo LIVE');
    const tk = (await api('POST', '/auth/login', { email: 'cliente@demo.ao', senha: 'Demo@123' })).data.access_token;
    const provs = (await api('GET', '/locations/provincias')).data; const lu = provs.find((p) => p.nome === 'Luanda');
    const muns = (await api('GET', `/locations/provincias/${lu.id}/municipios`)).data;
    const end = (await api('POST', '/me/enderecos', { destinatario: 'Cliente Demo', telefone: '923111222', provincia_id: lu.id, municipio_id: muns.find((m) => m.nome === 'Talatona').id }, tk)).data;
    await api('DELETE', '/me/carrinho', null, tk);
    const spark = (await api('GET', '/catalog/products?q=spark')).data.itens[0];
    await api('PUT', `/me/carrinho/${spark.id}`, { quantidade: 1 }, tk);
    const ck = (await api('POST', '/checkout', { endereco_id: end.id }, tk)).data;
    const pay = await api('POST', `/checkout/${ck.id}/pagar`, null, tk);
    ok(pay.status === 202 && pay.data.simulado === false, 'pagamento criado como real (não simulado)');
    ok(charges.length === 1 && charges[0].auth === 'Bearer chave-teste' && charges[0].body.amount === ck.total && charges[0].body.currency === 'AOA', 'cobrança enviada ao prestador com valor correcto');
    await sleep(7000);
    ok((await api('GET', `/checkout/${ck.id}/pagamento`, null, tk)).data.pagamento.estado === 'pendente', 'sem webhook, continua pendente (nunca confirma sozinho)');
    const body = JSON.stringify({ reference: ck.codigo, status: 'paid', transaction_id: 'TX-123' });
    const sig = crypto.createHmac('sha256', SECRET).update(body).digest('hex');
    const bad = await fetch(BASE + '/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-signature': 'abc' }, body });
    ok(bad.status === 401, 'webhook com assinatura inválida é recusado');
    const good = await fetch(BASE + '/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-signature': sig }, body });
    ok(good.status === 200, 'webhook assinado aceite');
    ok((await api('GET', `/checkout/${ck.id}/pagamento`, null, tk)).data.pagamento.estado === 'pago', 'pagamento passa a "pago" após webhook');
    const again = await fetch(BASE + '/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-signature': sig }, body });
    ok(again.status === 200, 'webhook repetido é idempotente');
    const det = (await api('GET', `/checkout/${ck.id}`, null, tk)).data;
    ok(det.estado === 'pago' && det.encomendas[0].estado === 'paga', 'encomenda paga');
  } finally { srv.kill(); mock.close(); }
  console.log(`\n${passed} passaram, ${failed} falharam.`); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
