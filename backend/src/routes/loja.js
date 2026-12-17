const router = require('express').Router();
const { z } = require('zod');
const { query, tx } = require('../db');
const { wrap, validate, HttpError, absUrl, pageParams } = require('../utils/http');
const { authenticate, requireRole, loadLoja, requireLojaAprovada } = require('../middleware/auth');
const { IMG } = require('../utils/sql');
const stockSvc = require('../services/stock');
const { mudarEstadoEncomenda } = require('../services/orders');
const { getSetting } = require('../services/config');
const { audit, notifyAdmins } = require('../services/audit');

router.use(authenticate, requireRole('loja'), loadLoja);

const ESTADOS_PAGOS = `('paga','em_preparacao','enviada','entregue','concluida')`;

/* ---------- Perfil e zonas de entrega ---------- */
router.get('/perfil', wrap(async (req, res) => {
  const l = (await query(
    `SELECT l.*, p.nome AS provincia, m.nome AS municipio, c.nome AS comuna, pl.nome AS plano, COALESCE(l.comissao_pct, pl.comissao_pct) AS comissao_efectiva
       FROM lojas l JOIN provincias p ON p.id=l.provincia_id JOIN municipios m ON m.id=l.municipio_id
       LEFT JOIN comunas c ON c.id=l.comuna_id LEFT JOIN planos pl ON pl.id=l.plano_id WHERE l.id=$1`, [req.loja.id])).rows[0];
  res.json({ ...l, logo_url: absUrl(l.logo_url), foto_url: absUrl(l.foto_url) });
}));
router.put('/perfil', validate(z.object({
  nome: z.string().trim().min(2), responsavel: z.string().trim().min(2), telefone: z.string().trim().regex(/^\+?\d{9,15}$/),
  email: z.string().trim().email(), nif: z.string().trim().optional().nullable(), endereco: z.string().trim().min(3),
  descricao: z.string().trim().optional().nullable(), logo_url: z.string().optional().nullable(), foto_url: z.string().optional().nullable(),
  provincia_id: z.coerce.number().int(), municipio_id: z.coerce.number().int(), comuna_id: z.coerce.number().int().optional().nullable(),
})), wrap(async (req, res) => {
  const b = req.body;
  const ok = (await query(`SELECT 1 FROM municipios WHERE id=$1 AND provincia_id=$2`, [b.municipio_id, b.provincia_id])).rows[0];
  if (!ok) throw new HttpError(400, 'O município não pertence à província indicada.');
  await query(
    `UPDATE lojas SET nome=$2,responsavel=$3,telefone=$4,email=$5,nif=$6,endereco=$7,descricao=$8,logo_url=$9,foto_url=$10,provincia_id=$11,municipio_id=$12,comuna_id=$13 WHERE id=$1`,
    [req.loja.id, b.nome, b.responsavel, b.telefone, b.email, b.nif || null, b.endereco, b.descricao || null, b.logo_url || null, b.foto_url || null, b.provincia_id, b.municipio_id, b.comuna_id || null]);
  await audit(req, 'editar_loja', 'loja', req.loja.id);
  res.json({ ok: true });
}));

const zonaSchema = z.object({ provincia_id: z.coerce.number().int(), municipio_id: z.coerce.number().int().optional().nullable(),
  taxa: z.coerce.number().min(0), prazo_dias: z.coerce.number().int().min(0).max(60) });
const ZONA_SQL = `SELECT z.*, p.nome AS provincia, m.nome AS municipio FROM zonas_entrega z JOIN provincias p ON p.id=z.provincia_id LEFT JOIN municipios m ON m.id=z.municipio_id`;
router.get('/zonas', wrap(async (req, res) => res.json((await query(`${ZONA_SQL} WHERE z.loja_id=$1 ORDER BY p.nome, m.nome NULLS FIRST`, [req.loja.id])).rows)));
router.post('/zonas', validate(zonaSchema), wrap(async (req, res) => {
  const b = req.body;
  if (b.municipio_id) {
    const ok = (await query(`SELECT 1 FROM municipios WHERE id=$1 AND provincia_id=$2`, [b.municipio_id, b.provincia_id])).rows[0];
    if (!ok) throw new HttpError(400, 'O município não pertence à província indicada.');
  }
  const r = await query(`INSERT INTO zonas_entrega(loja_id,provincia_id,municipio_id,taxa,prazo_dias) VALUES($1,$2,$3,$4,$5) RETURNING id`,
    [req.loja.id, b.provincia_id, b.municipio_id || null, b.taxa, b.prazo_dias]);
  res.status(201).json((await query(`${ZONA_SQL} WHERE z.id=$1`, [r.rows[0].id])).rows[0]);
}));
router.put('/zonas/:id', validate(zonaSchema), wrap(async (req, res) => {
  const b = req.body;
  const r = await query(`UPDATE zonas_entrega SET provincia_id=$3,municipio_id=$4,taxa=$5,prazo_dias=$6 WHERE id=$1 AND loja_id=$2 RETURNING id`,
    [req.params.id, req.loja.id, b.provincia_id, b.municipio_id || null, b.taxa, b.prazo_dias]);
  if (!r.rows[0]) throw new HttpError(404, 'Zona não encontrada.');
  res.json((await query(`${ZONA_SQL} WHERE z.id=$1`, [req.params.id])).rows[0]);
}));
router.delete('/zonas/:id', wrap(async (req, res) => {
  await query(`DELETE FROM zonas_entrega WHERE id=$1 AND loja_id=$2`, [req.params.id, req.loja.id]);
  res.json({ ok: true });
}));

/* ---------- Dashboard ---------- */
router.get('/dashboard', wrap(async (req, res) => {
  const id = req.loja.id;
  const [prod, enc, estados, baixa] = await Promise.all([
    query(`SELECT COUNT(*) AS produtos, COALESCE(SUM(stock),0) AS stock_total, COALESCE(SUM(stock-stock_reservado),0) AS stock_disponivel,
                  COUNT(*) FILTER (WHERE ativo AND stock - stock_reservado <= 0) AS esgotados,
                  COUNT(*) FILTER (WHERE ativo AND stock - stock_reservado > 0 AND stock - stock_reservado <= stock_minimo) AS stock_baixo,
                  COUNT(*) FILTER (WHERE publicacao='pendente') AS por_aprovar
             FROM produtos WHERE loja_id=$1`, [id]),
    query(`SELECT COUNT(*) FILTER (WHERE estado <> 'aguarda_pagamento') AS encomendas,
                  COUNT(*) FILTER (WHERE estado='concluida') AS vendas,
                  COALESCE(SUM(total) FILTER (WHERE estado IN ${ESTADOS_PAGOS}),0) AS receita,
                  COALESCE(SUM(total) FILTER (WHERE estado='concluida'),0) AS receita_concluida
             FROM encomendas WHERE loja_id=$1`, [id]),
    query(`SELECT estado, COUNT(*) AS n FROM encomendas WHERE loja_id=$1 GROUP BY estado`, [id]),
    query(`SELECT COALESCE(SUM(valor_comissao) FILTER (WHERE estado<>'anulada'),0) AS comissoes, COALESCE(SUM(valor_liquido) FILTER (WHERE estado<>'anulada'),0) AS liquido FROM comissoes WHERE loja_id=$1`, [id]),
  ]);
  res.json({
    ...prod.rows[0], ...enc.rows[0], ...baixa.rows[0],
    encomendas_por_estado: Object.fromEntries(estados.rows.map((r) => [r.estado, r.n])),
    loja_estado: req.loja.estado,
  });
}));

/* ---------- Produtos ---------- */
const prodSchema = z.object({
  marca_id: z.coerce.number().int(), categoria_id: z.coerce.number().int().optional().nullable(),
  modelo: z.string().trim().min(1), nome: z.string().trim().min(3), descricao: z.string().trim().optional().nullable(),
  preco: z.coerce.number().positive(), preco_promocional: z.coerce.number().positive().optional().nullable(),
  stock: z.coerce.number().int().min(0).default(0), stock_minimo: z.coerce.number().int().min(0).default(3),
  cor: z.string().trim().optional().nullable(), ram_gb: z.coerce.number().int().positive().optional().nullable(),
  armazenamento_gb: z.coerce.number().int().positive().optional().nullable(),
  estado_equipamento: z.enum(['novo', 'usado', 'recondicionado']).default('novo'),
  garantia_meses: z.coerce.number().int().min(0).default(0), codigo_interno: z.string().trim().optional().nullable(),
  video_url: z.string().optional().nullable(), especificacoes: z.record(z.string()).optional(),
  imagens: z.array(z.string()).max(10).optional(),
}).refine((d) => d.preco_promocional == null || d.preco_promocional < d.preco, { message: 'O preço promocional deve ser inferior ao preço.', path: ['preco_promocional'] });

const LISTA_SQL = `SELECT p.*, (p.stock - p.stock_reservado) AS disponivel, m.nome AS marca, c.nome AS categoria, ${IMG}
  FROM produtos p JOIN marcas m ON m.id=p.marca_id LEFT JOIN categorias c ON c.id=p.categoria_id`;
const fmt = (p) => ({ ...p, imagens: (p.imagens || []).map(absUrl), imagem: absUrl((p.imagens || [])[0]) });

router.get('/produtos', wrap(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const w = ['p.loja_id=$1']; const params = [req.loja.id];
  if (req.query.q) { params.push(`%${req.query.q}%`); w.push(`(p.nome ILIKE $${params.length} OR p.modelo ILIKE $${params.length} OR p.codigo_interno ILIKE $${params.length})`); }
  if (req.query.publicacao) { params.push(req.query.publicacao); w.push(`p.publicacao=$${params.length}`); }
  if (req.query.stock === 'baixo') w.push('p.stock - p.stock_reservado > 0 AND p.stock - p.stock_reservado <= p.stock_minimo');
  if (req.query.stock === 'esgotado') w.push('p.stock - p.stock_reservado <= 0');
  const where = w.join(' AND ');
  const total = (await query(`SELECT COUNT(*) FROM produtos p WHERE ${where}`, params)).rows[0].count;
  const rows = (await query(`${LISTA_SQL} WHERE ${where} ORDER BY p.atualizado_em DESC LIMIT ${limit} OFFSET ${offset}`, params)).rows;
  res.json({ itens: rows.map(fmt), total, pagina: page, limite: limit });
}));

router.get('/produtos/:id', wrap(async (req, res) => {
  const r = (await query(`${LISTA_SQL} WHERE p.id=$1 AND p.loja_id=$2`, [req.params.id, req.loja.id])).rows[0];
  if (!r) throw new HttpError(404, 'Produto não encontrado.');
  res.json(fmt(r));
}));

async function gravarImagens(c, produtoId, urls) {
  await c.query(`DELETE FROM produtos_imagens WHERE produto_id=$1`, [produtoId]);
  for (let i = 0; i < urls.length; i++) {
    const u = urls[i].replace(/^https?:\/\/[^/]+/, '');
    await c.query(`INSERT INTO produtos_imagens(produto_id,url,ordem) VALUES($1,$2,$3)`, [produtoId, u, i]);
  }
}

router.post('/produtos', requireLojaAprovada, validate(prodSchema), wrap(async (req, res) => {
  const b = req.body;
  const id = await tx(async (c) => {
    const plano = (await c.query(`SELECT pl.max_produtos FROM lojas l LEFT JOIN planos pl ON pl.id=l.plano_id WHERE l.id=$1`, [req.loja.id])).rows[0];
    if (plano?.max_produtos) {
      const n = (await c.query(`SELECT COUNT(*) FROM produtos WHERE loja_id=$1`, [req.loja.id])).rows[0].count;
      if (n >= plano.max_produtos) throw new HttpError(403, `O seu plano permite até ${plano.max_produtos} produtos. Peça uma mudança de plano.`);
    }
    const auto = (await getSetting(c, 'aprovacao_produtos', 'manual')) === 'automatica';
    const r = (await c.query(
      `INSERT INTO produtos(loja_id,marca_id,categoria_id,modelo,nome,descricao,preco,preco_promocional,stock,stock_minimo,cor,ram_gb,armazenamento_gb,
         estado_equipamento,garantia_meses,codigo_interno,video_url,especificacoes,publicacao)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
      [req.loja.id, b.marca_id, b.categoria_id || null, b.modelo, b.nome, b.descricao || null, b.preco, b.preco_promocional ?? null, b.stock, b.stock_minimo,
        b.cor || null, b.ram_gb || null, b.armazenamento_gb || null, b.estado_equipamento, b.garantia_meses, b.codigo_interno || null,
        b.video_url || null, JSON.stringify(b.especificacoes || {}), auto ? 'publicado' : 'pendente'])).rows[0];
    if (b.stock > 0) await c.query(`INSERT INTO stock_movimentos(produto_id,tipo,quantidade,motivo,usuario_id,stock_depois) VALUES($1,'entrada',$2,'Stock inicial',$3,$2)`, [r.id, b.stock, req.user.id]);
    if (b.imagens?.length) await gravarImagens(c, r.id, b.imagens);
    if (!auto) await notifyAdmins(c, 'Produto para aprovar', `${req.loja.nome}: ${b.nome}`, 'produto', r.id);
    return r.id;
  });
  await audit(req, 'criar_produto', 'produto', id);
  res.status(201).json(fmt((await query(`${LISTA_SQL} WHERE p.id=$1`, [id])).rows[0]));
}));

router.put('/produtos/:id', requireLojaAprovada, validate(prodSchema), wrap(async (req, res) => {
  const b = req.body;
  await tx(async (c) => {
    const cur = (await c.query(`SELECT * FROM produtos WHERE id=$1 AND loja_id=$2 FOR UPDATE`, [req.params.id, req.loja.id])).rows[0];
    if (!cur) throw new HttpError(404, 'Produto não encontrado.');
    // O stock só se altera por movimentos (campo "stock" ignorado aqui).
    await c.query(
      `UPDATE produtos SET marca_id=$3,categoria_id=$4,modelo=$5,nome=$6,descricao=$7,preco=$8,preco_promocional=$9,stock_minimo=$10,cor=$11,ram_gb=$12,
         armazenamento_gb=$13,estado_equipamento=$14,garantia_meses=$15,codigo_interno=$16,video_url=$17,especificacoes=$18,atualizado_em=now()
       WHERE id=$1 AND loja_id=$2`,
      [req.params.id, req.loja.id, b.marca_id, b.categoria_id || null, b.modelo, b.nome, b.descricao || null, b.preco, b.preco_promocional ?? null, b.stock_minimo,
        b.cor || null, b.ram_gb || null, b.armazenamento_gb || null, b.estado_equipamento, b.garantia_meses, b.codigo_interno || null, b.video_url || null,
        JSON.stringify(b.especificacoes || {})]);
    if (b.imagens) await gravarImagens(c, req.params.id, b.imagens);
  });
  await audit(req, 'editar_produto', 'produto', req.params.id, { preco: b.preco, preco_promocional: b.preco_promocional });
  res.json(fmt((await query(`${LISTA_SQL} WHERE p.id=$1`, [req.params.id])).rows[0]));
}));

router.patch('/produtos/:id/ativo', validate(z.object({ ativo: z.boolean() })), wrap(async (req, res) => {
  const r = await query(`UPDATE produtos SET ativo=$3, atualizado_em=now() WHERE id=$1 AND loja_id=$2 RETURNING id,ativo`, [req.params.id, req.loja.id, req.body.ativo]);
  if (!r.rows[0]) throw new HttpError(404, 'Produto não encontrado.');
  await audit(req, req.body.ativo ? 'activar_produto' : 'desactivar_produto', 'produto', req.params.id);
  res.json(r.rows[0]);
}));

router.delete('/produtos/:id', wrap(async (req, res) => {
  const used = (await query(`SELECT 1 FROM encomenda_itens WHERE produto_id=$1 LIMIT 1`, [req.params.id])).rows[0];
  if (used) throw new HttpError(409, 'Este produto já tem encomendas. Desactive-o em vez de eliminar.');
  const r = await query(`DELETE FROM produtos WHERE id=$1 AND loja_id=$2 RETURNING id`, [req.params.id, req.loja.id]);
  if (!r.rows[0]) throw new HttpError(404, 'Produto não encontrado.');
  await audit(req, 'eliminar_produto', 'produto', req.params.id);
  res.json({ ok: true });
}));

router.post('/produtos/:id/stock', validate(z.object({ tipo: z.enum(['entrada', 'saida', 'ajuste']), quantidade: z.coerce.number().int().min(0), motivo: z.string().trim().optional() })),
  wrap(async (req, res) => {
    const out = await tx(async (c) => {
      const own = (await c.query(`SELECT 1 FROM produtos WHERE id=$1 AND loja_id=$2`, [req.params.id, req.loja.id])).rows[0];
      if (!own) throw new HttpError(404, 'Produto não encontrado.');
      return stockSvc.movimentoManual(c, req.params.id, req.body.tipo, req.body.quantidade, req.body.motivo, req.user.id);
    });
    await audit(req, 'movimento_stock', 'produto', req.params.id, req.body);
    res.json(out);
  }));

router.get('/produtos/:id/movimentos', wrap(async (req, res) => {
  const own = (await query(`SELECT 1 FROM produtos WHERE id=$1 AND loja_id=$2`, [req.params.id, req.loja.id])).rows[0];
  if (!own) throw new HttpError(404, 'Produto não encontrado.');
  res.json((await query(`SELECT m.*, e.codigo AS encomenda_codigo FROM stock_movimentos m LEFT JOIN encomendas e ON e.id=m.encomenda_id WHERE m.produto_id=$1 ORDER BY m.criado_em DESC, m.id DESC LIMIT 200`, [req.params.id])).rows);
}));

/* ---------- Encomendas ---------- */
router.get('/encomendas', wrap(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const w = [`e.loja_id=$1`, `e.estado <> 'aguarda_pagamento'`]; const p = [req.loja.id];
  if (req.query.estado) { p.push(req.query.estado); w.push(`e.estado=$${p.length}`); }
  if (req.query.q) { p.push(`%${req.query.q}%`); w.push(`(e.codigo ILIKE $${p.length} OR u.nome ILIKE $${p.length})`); }
  const where = w.join(' AND ');
  const total = (await query(`SELECT COUNT(*) FROM encomendas e JOIN usuarios u ON u.id=e.cliente_id WHERE ${where}`, p)).rows[0].count;
  const rows = (await query(
    `SELECT e.id,e.codigo,e.estado,e.total,e.criado_em,u.nome AS cliente, pr.nome AS provincia, m.nome AS municipio,
            (SELECT COALESCE(SUM(quantidade),0) FROM encomenda_itens WHERE encomenda_id=e.id) AS unidades
       FROM encomendas e JOIN usuarios u ON u.id=e.cliente_id JOIN checkouts k ON k.id=e.checkout_id
       JOIN provincias pr ON pr.id=k.provincia_id JOIN municipios m ON m.id=k.municipio_id
      WHERE ${where} ORDER BY e.criado_em DESC LIMIT ${limit} OFFSET ${offset}`, p)).rows;
  res.json({ itens: rows, total, pagina: page, limite: limit });
}));

router.get('/encomendas/:id', wrap(async (req, res) => {
  const e = (await query(
    `SELECT e.*, u.nome AS cliente, k.destinatario, k.telefone, k.bairro, k.referencia, pr.nome AS provincia, m.nome AS municipio, c.nome AS comuna,
            en.estado AS entrega_estado, en.codigo_rastreio, en.previsao, pg.estado AS pagamento_estado, pg.simulado AS pagamento_simulado, pg.pago_em
       FROM encomendas e JOIN usuarios u ON u.id=e.cliente_id JOIN checkouts k ON k.id=e.checkout_id
       JOIN provincias pr ON pr.id=k.provincia_id JOIN municipios m ON m.id=k.municipio_id LEFT JOIN comunas c ON c.id=k.comuna_id
       LEFT JOIN entregas en ON en.encomenda_id=e.id
       LEFT JOIN LATERAL (SELECT estado,simulado,pago_em FROM pagamentos WHERE checkout_id=e.checkout_id ORDER BY id DESC LIMIT 1) pg ON true
      WHERE e.id=$1 AND e.loja_id=$2`, [req.params.id, req.loja.id])).rows[0];
  if (!e) throw new HttpError(404, 'Encomenda não encontrada.');
  e.itens = (await query(`SELECT * FROM encomenda_itens WHERE encomenda_id=$1`, [e.id])).rows.map((i) => ({ ...i, imagem_url: absUrl(i.imagem_url) }));
  e.eventos = (await query(`SELECT estado,nota,criado_em FROM encomenda_eventos WHERE encomenda_id=$1 ORDER BY id`, [e.id])).rows;
  res.json(e);
}));

router.put('/encomendas/:id/estado', validate(z.object({ estado: z.enum(['em_preparacao', 'enviada', 'entregue', 'concluida', 'cancelada']), nota: z.string().trim().optional(), rastreio: z.string().trim().optional() })),
  wrap(async (req, res) => {
    const out = await mudarEstadoEncomenda({ encomendaId: req.params.id, lojaId: req.loja.id, novoEstado: req.body.estado, nota: req.body.nota, rastreio: req.body.rastreio, usuarioId: req.user.id });
    await audit(req, 'estado_encomenda', 'encomenda', req.params.id, req.body);
    res.json(out);
  }));

/* ---------- Relatórios e comissões ---------- */
router.get('/relatorios/vendas', wrap(async (req, res) => {
  const de = req.query.de || new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const ate = req.query.ate || new Date().toISOString().slice(0, 10);
  const p = [req.loja.id, de, ate];
  const base = `e.loja_id=$1 AND e.estado IN ${ESTADOS_PAGOS} AND e.criado_em >= $2::date AND e.criado_em < ($3::date + 1)`;
  const [dias, totais, top, estados] = await Promise.all([
    query(`SELECT to_char(d::date,'YYYY-MM-DD') AS dia, COALESCE(x.n,0) AS encomendas, COALESCE(x.receita,0) AS receita
             FROM generate_series($2::date,$3::date,'1 day') d
             LEFT JOIN (SELECT e.criado_em::date AS dia, COUNT(*) n, SUM(e.total) receita FROM encomendas e WHERE ${base} GROUP BY 1) x ON x.dia=d::date ORDER BY d`, p),
    query(`SELECT COUNT(*) AS encomendas, COALESCE(SUM(e.total),0) AS receita, COALESCE(AVG(e.total),0) AS ticket_medio FROM encomendas e WHERE ${base}`, p),
    query(`SELECT i.produto_id, i.nome, SUM(i.quantidade) AS unidades, SUM(i.total) AS receita FROM encomenda_itens i JOIN encomendas e ON e.id=i.encomenda_id WHERE ${base} GROUP BY i.produto_id,i.nome ORDER BY receita DESC LIMIT 10`, p),
    query(`SELECT e.estado, COUNT(*) AS n FROM encomendas e WHERE e.loja_id=$1 AND e.criado_em >= $2::date AND e.criado_em < ($3::date + 1) GROUP BY 1`, p),
  ]);
  res.json({ de, ate, dias: dias.rows, totais: totais.rows[0], top_produtos: top.rows, por_estado: estados.rows });
}));

router.get('/comissoes', wrap(async (req, res) => {
  res.json((await query(
    `SELECT c.*, e.codigo AS encomenda_codigo FROM comissoes c JOIN encomendas e ON e.id=c.encomenda_id WHERE c.loja_id=$1 ORDER BY c.criado_em DESC LIMIT 200`, [req.loja.id])).rows);
}));

/* ---------- Notificações ---------- */
router.get('/notificacoes', wrap(async (req, res) => {
  const itens = (await query(`SELECT * FROM notificacoes WHERE usuario_id=$1 ORDER BY criado_em DESC LIMIT 100`, [req.user.id])).rows;
  res.json({ itens, nao_lidas: itens.filter((n) => !n.lida).length });
}));
router.post('/notificacoes/ler', wrap(async (req, res) => {
  await query(`UPDATE notificacoes SET lida=true WHERE usuario_id=$1`, [req.user.id]);
  res.json({ ok: true });
}));

module.exports = router;
