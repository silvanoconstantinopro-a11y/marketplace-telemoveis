const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const config = require('./config');
const { errorHandler } = require('./utils/http');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const PUBLIC_DIR = process.env.PUBLIC_DIR || path.join(__dirname, '../public');         // build do portal web (+ app web em /app)
const DOWNLOADS_DIR = process.env.DOWNLOADS_DIR || path.join(__dirname, '../downloads'); // APK da app Android
const UPLOADS_DIR = path.join(__dirname, '../uploads');                                  // ficheiros antigos em disco (legado)

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:', 'blob:', 'https:'],
      'connect-src': ["'self'"],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      'frame-ancestors': ["'self'"],
    },
  },
}));
app.use(cors({ origin: config.corsOrigins.length ? config.corsOrigins : true, credentials: false }));
// guarda o corpo bruto para validar a assinatura do webhook de pagamentos
app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));

// Ficheiros enviados: base de dados primeiro, disco (legado) depois.
app.get('/uploads/*', require('./routes/uploads').servir);
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d', fallthrough: true }));

/* ---------- Estado, informação da app e download ---------- */
const apkLocal = () => {
  try {
    const f = fs.readdirSync(DOWNLOADS_DIR).filter((n) => n.toLowerCase().endsWith('.apk'));
    const nome = f.find((n) => n === 'marketplace-telemoveis.apk') || f[0];
    if (!nome) return null;
    const st = fs.statSync(path.join(DOWNLOADS_DIR, nome));
    return { nome, tamanho_mb: Math.round((st.size / 1048576) * 10) / 10, actualizado_em: st.mtime };
  } catch { return null; }
};
const webApp = () => fs.existsSync(path.join(PUBLIC_DIR, 'app', 'index.html'));

app.get('/api/health', (_req, res) => res.json({ ok: true, pagamentos: config.paymentMode }));
app.get('/api/app/info', (_req, res) => {
  const apk = apkLocal();
  res.set('Cache-Control', 'no-cache');
  res.json({
    nome: config.appNome, versao: config.appVersao,
    modo_pagamento: config.paymentMode, demo: config.demo,
    android: config.apkUrl
      ? { disponivel: true, url: config.apkUrl, externo: true }
      : apk ? { disponivel: true, url: '/download/app.apk', tamanho_mb: apk.tamanho_mb, actualizado_em: apk.actualizado_em } : { disponivel: false },
    web_app: { disponivel: webApp(), url: '/app/' },
  });
});
app.get('/download/app.apk', (req, res) => {
  if (config.apkUrl) return res.redirect(302, config.apkUrl);
  const apk = apkLocal();
  if (!apk) return res.status(404).json({ erro: 'O ficheiro da aplicação Android ainda não está disponível.' });
  res.set({ 'Content-Type': 'application/vnd.android.package-archive', 'X-Content-Type-Options': 'nosniff' });
  res.download(path.join(DOWNLOADS_DIR, apk.nome), 'marketplace-telemoveis.apk');
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/locations', require('./routes/locations'));
app.use('/api/catalog', require('./routes/catalog'));
app.use('/api/uploads', require('./routes/uploads'));
app.use('/api/me', require('./routes/me'));
app.use('/api', require('./routes/checkout'));
app.use('/api/loja', require('./routes/loja'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', (_req, res) => res.status(404).json({ erro: 'Recurso não encontrado.' }));

/* ---------- Portal web (React) e app web (Expo) servidos pelo mesmo serviço ---------- */
{
  app.use(express.static(PUBLIC_DIR, {
    index: false,
    setHeaders: (res, file) => {
      res.setHeader('Cache-Control', /\/(assets|_expo)\//.test(file) ? 'public, max-age=31536000, immutable' : 'public, max-age=300');
    },
  }));
  // O ficheiro é verificado por pedido: não depende de o build existir quando o servidor arranca.
  const spa = (file) => (_req, res, next) => {
    if (!fs.existsSync(file)) return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile(file);
  };
  app.get(/^\/app(\/.*)?$/, spa(path.join(PUBLIC_DIR, 'app', 'index.html')));
  app.get(/^\/(?!api\/|uploads\/|download\/).*/, spa(path.join(PUBLIC_DIR, 'index.html')));
}

app.use(errorHandler);
module.exports = app;
