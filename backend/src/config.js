require('dotenv').config();

const env = process.env;
const nodeEnv = env.NODE_ENV || 'development';
const port = Number(env.PORT || 4000);

/** URL público do backend: PUBLIC_URL, ou o que a hospedagem fornece automaticamente. */
function resolvePublicUrl() {
  if (env.PUBLIC_URL) return env.PUBLIC_URL;
  if (env.RENDER_EXTERNAL_URL) return env.RENDER_EXTERNAL_URL;
  if (env.RAILWAY_PUBLIC_DOMAIN) return `https://${env.RAILWAY_PUBLIC_DOMAIN}`;
  if (env.FLY_APP_NAME) return `https://${env.FLY_APP_NAME}.fly.dev`;
  return `http://localhost:${port}`;
}

const config = {
  port,
  nodeEnv,
  databaseUrl: env.DATABASE_URL || 'postgres://mkt:mkt@localhost:5432/marketplace',
  // Neon (e a maioria dos Postgres geridos) exige SSL. Auto-detecta; pode forçar com DATABASE_SSL=true|false.
  databaseSsl: env.DATABASE_SSL ? env.DATABASE_SSL === 'true' : undefined,
  dbPoolMax: Number(env.DB_POOL_MAX || 10),
  jwtSecret: env.JWT_SECRET || 'dev-access-secret',
  jwtRefreshSecret: env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
  accessTtl: '8h',
  refreshTtl: '30d',
  publicUrl: resolvePublicUrl().replace(/\/$/, ''),
  corsOrigins: (env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  paymentMode: (env.PAYMENT_MODE || 'SIMULATED').toUpperCase(),
  paymentSimSeconds: Number(env.PAYMENT_SIMULATION_SECONDS || 5),
  paymentProviderUrl: env.PAYMENT_PROVIDER_URL || '',
  paymentProviderKey: env.PAYMENT_PROVIDER_KEY || '',
  paymentWebhookSecret: env.PAYMENT_WEBHOOK_SECRET || '',
  reservaMinutos: Number(env.RESERVA_MINUTOS || 15),
  taxaEntregaPadrao: Number(env.TAXA_ENTREGA_PADRAO || 2000),
  // Aplicação (download e versão web da app móvel)
  appNome: env.APP_NAME || 'Marketplace de Telemóveis',
  appVersao: env.APP_VERSION || '1.0.0',
  apkUrl: env.APK_URL || '',            // link externo do APK (GitHub Releases, Drive, etc.); se vazio usa downloads/*.apk
  // Intervalo da varredura de segurança (reservas expiradas / pagamentos simulados). Longo, para o Neon poder adormecer.
  sweepSeconds: Number(env.SWEEP_SECONDS || 600),
};

const isDevLike = ['development', 'test'].includes(nodeEnv);

// Trava de segurança: pagamento simulado nunca em produção.
if (nodeEnv === 'production' && config.paymentMode === 'SIMULATED') {
  throw new Error('PAYMENT_MODE=SIMULATED não é permitido com NODE_ENV=production. '
    + 'Para uma demonstração pública use NODE_ENV=staging; para vender a sério use PAYMENT_MODE=LIVE.');
}
// Fora do desenvolvimento local, os segredos têm de ser próprios (e não os valores de exemplo).
if (!isDevLike) {
  const fraco = (s) => s.length < 16 || s.startsWith('dev-') || s.startsWith('troque');
  if (fraco(config.jwtSecret) || fraco(config.jwtRefreshSecret)) {
    throw new Error('Defina JWT_SECRET e JWT_REFRESH_SECRET com pelo menos 16 caracteres (gere com: openssl rand -hex 32).');
  }
}
if (!['SIMULATED', 'LIVE'].includes(config.paymentMode)) {
  throw new Error('PAYMENT_MODE deve ser SIMULATED ou LIVE.');
}

config.isProduction = nodeEnv === 'production';
config.demo = config.paymentMode === 'SIMULATED';
module.exports = config;
