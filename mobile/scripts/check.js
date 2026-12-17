// Verificação de sintaxe JSX de todos os ficheiros (sem executar a app).
const { buildSync } = require('esbuild');
const fs = require('fs'); const path = require('path');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = [...walk('src'), 'App.js'].filter((f) => /\.jsx?$/.test(f));
let bad = 0;
for (const f of files) {
  try { buildSync({ entryPoints: [f], write: false, loader: { '.js': 'jsx' }, logLevel: 'silent' }); } catch (e) { bad++; console.error(f, e.errors?.[0]?.text); }
}
console.log(`${files.length} ficheiros verificados, ${bad} com erros.`); process.exit(bad ? 1 : 0);
