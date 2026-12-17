/* Carga inicial: localizações, planos, marcas, categorias, configurações e administrador.
   Com --demo cria também lojas, produtos, banners e um cliente de demonstração. */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool, tx } = require('../src/db');

const DEMO = process.argv.includes('--demo');
const FORCE_LOCATIONS = process.argv.includes('--force-locations');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@marketplace.ao';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@123';
if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
  console.error('Defina ADMIN_PASSWORD (palavra-passe do administrador) antes de arrancar em produção.');
  process.exit(1);
}

async function seedLocations(c) {
  // Já carregadas? Não voltar a carregar (rápido no arranque e respeita as edições do administrador no painel).
  const ja = Number((await c.query(`SELECT COUNT(*) AS n FROM municipios`)).rows[0].n);
  if (ja > 0 && !FORCE_LOCATIONS) {
    const n = (await c.query(`SELECT (SELECT COUNT(*) FROM provincias) p, (SELECT COUNT(*) FROM municipios) m, (SELECT COUNT(*) FROM comunas) c`)).rows[0];
    console.log(`Localizações já carregadas: ${n.p} províncias, ${n.m} municípios, ${n.c} comunas.`);
    return;
  }
  const lines = fs.readFileSync(path.join(__dirname, '../db/locations.txt'), 'utf8').split(/\r?\n/);
  const provs = []; const muns = []; const coms = [];
  let prov = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const [nome, capital] = line.slice(1).split('|').map((s) => s.trim());
      prov = nome; provs.push([nome, capital]);
      continue;
    }
    const [munNome, comunasStr] = line.split(':').map((s) => s.trim());
    muns.push([prov, munNome]);
    if (comunasStr) for (const cn of comunasStr.split(',').map((s) => s.trim()).filter(Boolean)) coms.push([prov, munNome, cn]);
  }
  // Carga em bloco (poucas viagens à base de dados – importante com o Neon).
  await c.query(`INSERT INTO provincias(nome,capital) SELECT * FROM unnest($1::text[],$2::text[])
                 ON CONFLICT (nome) DO UPDATE SET capital=EXCLUDED.capital`, [provs.map((x) => x[0]), provs.map((x) => x[1])]);
  await c.query(`INSERT INTO municipios(provincia_id,nome)
                 SELECT p.id, t.mun FROM unnest($1::text[],$2::text[]) AS t(prov,mun) JOIN provincias p ON p.nome=t.prov
                 ON CONFLICT (provincia_id,nome) DO NOTHING`, [muns.map((x) => x[0]), muns.map((x) => x[1])]);
  await c.query(`INSERT INTO comunas(municipio_id,nome)
                 SELECT m.id, t.com FROM unnest($1::text[],$2::text[],$3::text[]) AS t(prov,mun,com)
                 JOIN provincias p ON p.nome=t.prov JOIN municipios m ON m.provincia_id=p.id AND m.nome=t.mun
                 ON CONFLICT (municipio_id,nome) DO NOTHING`, [coms.map((x) => x[0]), coms.map((x) => x[1]), coms.map((x) => x[2])]);
  const n = (await c.query(`SELECT (SELECT COUNT(*) FROM provincias) p, (SELECT COUNT(*) FROM municipios) m, (SELECT COUNT(*) FROM comunas) c`)).rows[0];
  console.log(`Localizações: ${n.p} províncias, ${n.m} municípios, ${n.c} comunas.`);
}

async function seedBase(c) {
  const planos = [
    ['Básico', 0, 8, 30, 'Para começar, sem mensalidade'],
    ['Profissional', 25000, 5, 200, 'Mais produtos e comissão reduzida'],
    ['Premium', 60000, 3, null, 'Sem limite de produtos e destaque na página inicial'],
  ];
  for (const p of planos) {
    await c.query(
      `INSERT INTO planos(nome,mensalidade,comissao_pct,max_produtos,descricao) VALUES($1,$2,$3,$4,$5)
       ON CONFLICT (nome) DO NOTHING`, p);
  }
  const marcas = ['Apple', 'Samsung', 'Xiaomi', 'Tecno', 'Infinix', 'Itel', 'Huawei', 'Outras marcas'];
  for (const m of marcas) {
    await c.query(`INSERT INTO marcas(nome,popular) VALUES($1,$2) ON CONFLICT (nome) DO NOTHING`, [m, m !== 'Outras marcas']);
  }
  for (const cat of ['Smartphones', 'Telemóveis básicos', 'Dobráveis']) {
    await c.query(`INSERT INTO categorias(nome) VALUES($1) ON CONFLICT (nome) DO NOTHING`, [cat]);
  }
  const cfg = [
    ['aprovacao_produtos', 'manual', 'manual = admin aprova produtos; automatica = publicados de imediato'],
    ['comissao_padrao_pct', '5', 'Comissão usada quando a loja não tem plano nem comissão própria'],
    ['taxa_entrega_padrao', '2000', 'Taxa quando a loja não definiu zonas de entrega (Kz)'],
    ['reserva_minutos', '15', 'Duração da reserva de stock durante o pagamento'],
    ['suporte_contacto', 'suporte@marketplace.ao', 'Contacto de suporte mostrado na aplicação'],
  ];
  for (const k of cfg) {
    await c.query(`INSERT INTO configuracoes(chave,valor,descricao) VALUES($1,$2,$3) ON CONFLICT (chave) DO NOTHING`, k);
  }
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await c.query(
    `INSERT INTO usuarios(nome,email,senha_hash,papel) VALUES('Administrador',$1,$2,'admin')
     ON CONFLICT (email) DO NOTHING`, [ADMIN_EMAIL, hash]);
  console.log(process.env.ADMIN_PASSWORD
    ? `Administrador: ${ADMIN_EMAIL} (palavra-passe definida em ADMIN_PASSWORD, usada só na criação da conta).`
    : `Administrador: ${ADMIN_EMAIL} (palavra-passe inicial: ${ADMIN_PASSWORD}) – altere-a após o primeiro acesso.`);
}

async function seedDemo(c) {
  // Imagens de demonstração: ficam na base de dados (tabela ficheiros) e são servidas em /uploads/demo/<nome>.png
  const imgDir = path.join(__dirname, '../db/demo-images');
  for (const f of fs.readdirSync(imgDir).filter((n) => n.endsWith('.png'))) {
    const dados = fs.readFileSync(path.join(imgDir, f));
    await c.query(
      `INSERT INTO ficheiros(nome,mime,tamanho,dados) VALUES($1,'image/png',$2,$3)
       ON CONFLICT (nome) DO UPDATE SET dados=EXCLUDED.dados, tamanho=EXCLUDED.tamanho, mime=EXCLUDED.mime WHERE ficheiros.tamanho <> EXCLUDED.tamanho`,
      [`demo/${f}`, dados.length, dados]);
  }

  const pw = await bcrypt.hash('Demo@123', 10);
  const lookup = async (prov, mun) => {
    const r = await c.query(
      `SELECT p.id pid, m.id mid FROM municipios m JOIN provincias p ON p.id=m.provincia_id WHERE p.nome=$1 AND m.nome=$2`, [prov, mun]);
    return r.rows[0];
  };
  const plano = (await c.query(`SELECT id FROM planos WHERE nome='Profissional'`)).rows[0].id;

  const lojas = [
    { email: 'loja1@demo.ao', nome: 'Talatona Mobile', resp: 'Ana Fernandes', prov: 'Luanda', mun: 'Talatona', end: 'Rua do Belas Shopping, Talatona', tel: '923000001' },
    { email: 'loja2@demo.ao', nome: 'Benguela Tech', resp: 'Carlos Domingos', prov: 'Benguela', mun: 'Benguela', end: 'Av. Norton de Matos, Benguela', tel: '923000002' },
  ];
  const lojaIds = [];
  for (const l of lojas) {
    const loc = await lookup(l.prov, l.mun);
    let u = await c.query(`SELECT id FROM usuarios WHERE email=$1`, [l.email]);
    if (!u.rows[0]) {
      u = await c.query(`INSERT INTO usuarios(nome,email,telefone,senha_hash,papel) VALUES($1,$2,$3,$4,'loja') RETURNING id`, [l.resp, l.email, l.tel, pw]);
    }
    const ex = await c.query(`SELECT id FROM lojas WHERE usuario_id=$1`, [u.rows[0].id]);
    let lojaId = ex.rows[0]?.id;
    if (!lojaId) {
      const r = await c.query(
        `INSERT INTO lojas(usuario_id,nome,responsavel,nif,telefone,email,provincia_id,municipio_id,endereco,descricao,estado,plano_id)
         VALUES($1,$2,$3,'5000000000',$4,$5,$6,$7,$8,$9,'aprovada',$10) RETURNING id`,
        [u.rows[0].id, l.nome, l.resp, l.tel, l.email, loc.pid, loc.mid, l.end, `${l.nome}: telemóveis novos e recondicionados com garantia.`, plano]);
      lojaId = r.rows[0].id;
      await c.query(`INSERT INTO zonas_entrega(loja_id,provincia_id,municipio_id,taxa,prazo_dias) VALUES($1,$2,NULL,$3,$4)`, [lojaId, loc.pid, 1500, 1]);
      const lua = await lookup('Luanda', 'Viana');
      if (l.prov !== 'Luanda') { /* Benguela entrega só na própria província */ }
      else await c.query(`INSERT INTO zonas_entrega(loja_id,provincia_id,municipio_id,taxa,prazo_dias) VALUES($1,$2,$3,$4,$5)`, [lojaId, lua.pid, lua.mid, 2500, 2]);
    }
    lojaIds.push(lojaId);
  }

  const marca = async (n) => (await c.query(`SELECT id FROM marcas WHERE nome=$1`, [n])).rows[0].id;
  const cat = (await c.query(`SELECT id FROM categorias WHERE nome='Smartphones'`)).rows[0].id;
  const produtos = [
    [0, 'Samsung', 'Galaxy A15', 'Samsung Galaxy A15 128GB', 145000, null, 20, 'Preto', 4, 128, 'novo', 12, 0, true],
    [0, 'Samsung', 'Galaxy S23', 'Samsung Galaxy S23 256GB', 690000, 640000, 6, 'Creme', 8, 256, 'novo', 12, 1, true],
    [0, 'Apple', 'iPhone 13', 'iPhone 13 128GB', 720000, null, 4, 'Meia-noite', 4, 128, 'recondicionado', 6, 2, true],
    [0, 'Xiaomi', 'Redmi Note 13', 'Xiaomi Redmi Note 13 256GB', 165000, 150000, 15, 'Azul', 8, 256, 'novo', 12, 3, false],
    [0, 'Tecno', 'Spark 20', 'Tecno Spark 20 128GB', 98000, null, 30, 'Verde', 8, 128, 'novo', 12, 4, false],
    [0, 'Infinix', 'Hot 40i', 'Infinix Hot 40i 128GB', 92000, 85000, 2, 'Preto', 4, 128, 'novo', 12, 5, false],
    [1, 'Apple', 'iPhone 14', 'iPhone 14 128GB', 810000, null, 5, 'Azul', 6, 128, 'novo', 12, 2, true],
    [1, 'Samsung', 'Galaxy A25', 'Samsung Galaxy A25 128GB', 175000, null, 12, 'Azul', 6, 128, 'novo', 12, 0, false],
    [1, 'Huawei', 'Nova Y72', 'Huawei Nova Y72 128GB', 130000, 120000, 8, 'Prata', 8, 128, 'novo', 12, 4, false],
    [1, 'Itel', 'A60s', 'Itel A60s 64GB', 62000, null, 40, 'Preto', 4, 64, 'novo', 6, 5, false],
    [1, 'Xiaomi', 'Poco X6', 'Xiaomi Poco X6 256GB', 250000, null, 0, 'Amarelo', 8, 256, 'novo', 12, 2, false],
    [1, 'Samsung', 'Galaxy S21', 'Samsung Galaxy S21 128GB', 350000, 320000, 3, 'Cinza', 8, 128, 'usado', 3, 3, false],
  ];
  let n = 0;
  for (const p of produtos) {
    const [li, mnome, modelo, nome, preco, promo, stock, cor, ram, arm, est, gar, pal, dest] = p;
    const code = `DEMO-${li}-${modelo.replace(/\s+/g, '').toUpperCase()}`;
    const ex = await c.query(`SELECT id FROM produtos WHERE loja_id=$1 AND codigo_interno=$2`, [lojaIds[li], code]);
    if (ex.rows[0]) continue;
    const r = await c.query(
      `INSERT INTO produtos(loja_id,marca_id,categoria_id,modelo,nome,descricao,preco,preco_promocional,stock,cor,ram_gb,armazenamento_gb,
        estado_equipamento,garantia_meses,codigo_interno,destaque,publicacao,especificacoes)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'publicado',$17) RETURNING id`,
      [lojaIds[li], await marca(mnome), cat, modelo, nome, `${nome}. Equipamento ${est} com ${gar} meses de garantia.`, preco, promo, stock, cor, ram, arm, est, gar, code, dest,
        JSON.stringify({ Ecrã: '6.5" ' + (pal % 2 ? 'AMOLED' : 'LCD'), Bateria: '5000 mAh', Câmara: '50 MP', Rede: '4G/5G' })]);
    await c.query(`INSERT INTO produtos_imagens(produto_id,url,ordem) VALUES($1,$2,0)`, [r.rows[0].id, `/uploads/demo/p${pal}.png`]);
    if (stock > 0) await c.query(`INSERT INTO stock_movimentos(produto_id,tipo,quantidade,motivo,stock_depois) VALUES($1,'entrada',$2,'Stock inicial (demo)',$2)`, [r.rows[0].id, stock]);
    n++;
  }
  const hasBanner = (await c.query(`SELECT 1 FROM banners LIMIT 1`)).rows[0];
  if (!hasBanner) {
    await c.query(`INSERT INTO banners(titulo,subtitulo,imagem_url,ordem) VALUES
      ('Ofertas de lançamento','Telemóveis com garantia entregues em Luanda','/uploads/demo/banner0.png',0),
      ('Recondicionados com garantia','Poupe sem abdicar da qualidade','/uploads/demo/banner1.png',1)`);
  } else { // bases criadas por versões anteriores usavam a imagem de um produto como banner
    await c.query(`UPDATE banners SET imagem_url='/uploads/demo/banner0.png' WHERE imagem_url='/uploads/demo/p0.png'`);
    await c.query(`UPDATE banners SET imagem_url='/uploads/demo/banner1.png' WHERE imagem_url='/uploads/demo/p3.png'`);
  }
  const hasCli = (await c.query(`SELECT 1 FROM usuarios WHERE email='cliente@demo.ao'`)).rows[0];
  if (!hasCli) {
    await c.query(`INSERT INTO usuarios(nome,email,telefone,senha_hash,papel) VALUES('Cliente Demo','cliente@demo.ao','923111222',$1,'cliente')`, [pw]);
  }
  console.log(`Demo: ${n} produtos novos. Contas (palavra-passe Demo@123): loja1@demo.ao, loja2@demo.ao, cliente@demo.ao`);
}

(async () => {
  await tx(async (c) => {
    await seedLocations(c);
    await seedBase(c);
    if (DEMO) await seedDemo(c);
  });
  await pool.end();
})().catch((e) => { console.error(e); process.exit(1); });
