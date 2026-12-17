#!/usr/bin/env node
/* Compila o portal web e a app web e coloca-os em backend/public (o servidor serve tudo no mesmo endereço):
     backend/public/        → portal de lojas/admin + página pública com o botão de download
     backend/public/app/    → aplicação móvel em versão web (instalável no ecrã principal)
   Uso:  npm run build        (na raiz do projecto)  ·  funciona em Windows, macOS e Linux. */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const alvo = path.join(raiz, 'backend', 'public');
const ci = process.argv.includes('--ci');

function correr(cwd, cmd, args) {
  console.log(`\n▶ ${path.relative(raiz, cwd) || '.'}: ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' } });
  if (r.status !== 0) { console.error(`\n✖ Falhou: ${cmd} ${args.join(' ')} (em ${cwd})`); process.exit(r.status || 1); }
}
function instalar(dir) {
  const temLock = fs.existsSync(path.join(dir, 'package-lock.json'));
  if (ci || !fs.existsSync(path.join(dir, 'node_modules'))) correr(dir, 'npm', [temLock ? 'ci' : 'install', '--no-audit', '--no-fund']);
}

const web = path.join(raiz, 'web');
const mobile = path.join(raiz, 'mobile');

instalar(web);
correr(web, 'npm', ['run', 'build']);
instalar(mobile);
correr(mobile, 'npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist']);

fs.rmSync(alvo, { recursive: true, force: true });
fs.cpSync(path.join(web, 'dist'), alvo, { recursive: true });
fs.cpSync(path.join(mobile, 'dist'), path.join(alvo, 'app'), { recursive: true });

const ok = (f) => fs.existsSync(path.join(alvo, f));
console.log(`\n✔ Pronto em backend/public  (portal: ${ok('index.html') ? 'sim' : 'NÃO'} · app web: ${ok('app/index.html') ? 'sim' : 'NÃO'})`);
console.log('  Arranque:  cd backend && npm run migrate && npm run seed:demo && npm start   →  http://localhost:4000');
