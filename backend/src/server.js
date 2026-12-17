const config = require('./config');
const app = require('./app');
const workers = require('./services/workers');
const { pool } = require('./db');

const server = app.listen(config.port, () => {
  console.log(`API em ${config.publicUrl} (porta ${config.port}) | pagamentos: ${config.paymentMode} | ambiente: ${config.nodeEnv}`);
  if (config.paymentMode === 'SIMULATED') {
    console.log(`⚠  MODO DEMONSTRAÇÃO: pagamentos confirmados automaticamente após ${config.paymentSimSeconds} s. Não usar em produção.`);
  }
  workers.iniciar();
});

let closing = false;
const stop = () => {
  if (closing) return;
  closing = true;
  workers.parar();
  server.close(async () => { try { await pool.end(); } finally { process.exit(0); } });
  setTimeout(() => process.exit(0), 8000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
