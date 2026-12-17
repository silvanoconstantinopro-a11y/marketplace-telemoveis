const router = require('express').Router();
const { z } = require('zod');
const { query, tx } = require('../db');
const { wrap, validate, HttpError, absUrl, pageParams } = require('../utils/http');
const { authenticate, requireRole } = require('../middleware/auth');
const { PRODUTO_BASE, serializarProduto } = require('../utils/sql');
const { audit, notify } = require('../services/audit');
const { mudarEstadoEncomenda } = require('../services/orders');

router.use(authenticate, requireRole('admin'));
const PAGOS = `('paga','em_preparacao','enviada','entregue','concluida')`;
const int = z.coerce.number().int();

/* ---------- Dashboard ---------- */
router.get('/dashboard', wrap(async (_req, res) => {
  const [a, b, c, d] = await Promise.all([
    query(`SELECT (SELECT COUNT(*) FROM lojas WHERE estado='aprovada') AS lojas_activas,
                  (SELECT COUNT(*) FROM lojas WHERE estado='pendente') AS lojas_pendentes,
                  (SELECT COUNT(*) FROM usuarios WHERE papel='cliente') AS clientes,
                  (SELECT COUNT(*) FROM produtos WHERE publicacao='publicado' AND ativo) AS produtos_publicados,
                  (SELECT COUNT(*) FROM produtos WHERE publicacao='pendente') AS produtos_pendentes,
                  (SELECT COUNT(*) FROM reclamacoes WHERE estado IN ('aberta','em_analise')) AS reclamacoes_abertas`),
    query(`SELECT COUNT(*) FILTER (WHERE estado IN ${PAGOS}) AS encomendas_pagas,
                  COALESCE(SUM(total) FILTER (WHERE estado IN ${PAGOS}),0) AS gmv,
                  COUNT(*) FILTER (WHERE estado='aguarda_pagamento') AS aguardam_pagamento
             FROM encomendas`),
    query(`SELECT COALESCE(SUM(valor_comissao) FILTER (WHERE estado<>'anulada'),0) AS comissoes,
                  COALESCE(SUM(valor_comissao) FILTER (WHERE estado='pendente'),0) AS comissoes_pendentes FROM comissoes`),
    query(`SELECT to_char(d::date,'YYYY-MM-DD') AS dia, COALESCE(x.n,0) AS encomendas, COALESCE(x.gmv,0) AS gmv
             FROM generate_series(CURRENT_DATE-13, CURRENT_DATE, '1 day') d
             LEFT JOIN (SELECT criado_em::date AS dia, COUNT(*) n, SUM(total) gmv FROM encomendas WHERE estado IN ${PAGOS} GROUP BY 1) x ON x.dia=d::date ORDER BY d`),
  ]);
  res.json({ ...a.rows[0], ...b.rows[0], ...c.rows[0], ultimos_14_dias: d.rows });
}));

/* ---------- Lojas ---------- */
router.get('/lojas', wrap(async (req, res) => {
  const w = ['true']; const p = [];
  if (req.query.estado) { p.push(req.query.estado); w.push(`l.estado=$${p.length}`); }
  if (req.query.q) { p.push(`%${req.query.q}%`); w.push(`(l.nome ILIKE $${p.length} OR l.responsavel ILIKE $${p.length} OR l.nif ILIKE $${p.length})`); }
  const rows = (await query(
    `SELECT l.id,l.nome,l.responsavel,l.nif,l.telefone,l.email,l.estado,l.criado_em,l.plano_id,l.comissao_pct, pr.nome AS provincia, m.nome AS municipio, pl.nome AS plano,
            (SELECT COUNT(*) FROM produtos WHERE loja_id=l.id) AS produtos,
            (SELECT COALESCE(SUM(total),0) FROM encomendas WHERE loja_id=l.id AND estado IN ${PAGOS}) AS vendas
       FROM lojas l JOIN provincias pr ON pr.id=l.provincia_id JOIN municipios m ON m.id=l.municipio_id LEFT JOIN planos pl ON pl.id=l.plano_id
      WHERE ${w.join(' AND ')} ORDER BY (l.estado='pendente') DESC, l.criado_em DESC`, p)).rows;
  res.json(rows);
}));
router.get('/lojas/:id', wrap(async (req, res) => {
  const l = (await query(
    `SELECT l.*, pr.nome AS provincia, m.nome AS municipio, c.nome AS comuna FROM lojas l JOIN provincias pr ON pr.id=l.provincia_id
       JOIN municipios m ON m.id=l.municipio_id LEFT JOIN comunas c ON c.id=l.comuna_id WHERE l.id=$1`, [req.params.id])).rows[0];
  if (!l) throw new HttpError(404, 'Loja não encontrada.');
  res.json({ ...l, logo_url: absUrl(l.logo_url), foto_url: absUrl(l.foto_url), documentos: (l.documentos || []).map(absUrl) });
}));
router.put('/lojas/:id/estado', validate(z.object({ estado: z.enum(['aprovada', 'rejeitada', 'suspensa', 'pendente']), motivo: z.string().trim().optional() })), wrap(async (req, res) => {
  const { estado, motivo } = req.body;
  if (['rejeitada', 'suspensa'].includes(estado) && !motivo) throw new HttpError(400, 'Indique o motivo.');
  const l = (await query(`UPDATE lojas SET estado=$2, motivo_estado=$3 WHERE id=$1 RETURNING usuario_id,nome`, [req.params.id, estado, motivo || null])).rows[0];
  if (!l) throw new HttpError(404, 'Loja não encontrada.');
  await notify(null, l.usuario_id, `Loja ${estado}`, motivo || (estado === 'aprovada' ? 'Já pode publicar produtos.' : ''), 'loja', Number(req.params.id));
  await audit(req, `loja_${estado}`, 'loja', req.params.id, { motivo });
  res.json({ ok: true });
}));
router.put('/lojas/:id/comercial', validate(z.object({ plano_id: int.optional().nullable(), comissao_pct: z.coerce.number().min(0).max(100).optional().nullable() })), wrap(async (req, res) => {
  await query(`UPDATE lojas SET plano_id=$2, comissao_pct=$3 WHERE id=$1`, [req.params.id, req.body.plano_id ?? null, req.body.comissao_pct ?? null]);
  await audit(req, 'loja_comercial', 'loja', req.params.id, req.body);
  res.json({ ok: true });
}));

/* ---------- Clientes ---------- */
router.get('/clientes', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const p = []; let w = `u.papel='cliente'`;
  if (req.query.q) { p.push(`%${req.query.q}%`); w += ` AND (u.nome ILIKE $1 OR u.email ILIKE $1 OR u.telefone ILIKE $1)`; }
  res.json((await query(
    `SELECT u.id,u.nome,u.email,u.telefone,u.ativo,u.criado_em,
            (SELECT COUNT(*) FROM encomendas WHERE cliente_id=u.id AND estado IN ${PAGOS}) AS encomendas,
            (SELECT COALESCE(SUM(total),0) FROM encomendas WHERE cliente_id=u.id AND estado IN ${PAGOS}) AS gasto
       FROM usuarios u WHERE ${w} ORDER BY u.criado_em DESC LIMIT ${limit} OFFSET ${offset}`, p)).rows);
}));
router.put('/usuarios/:id/ativo', validate(z.object({ ativo: z.boolean() })), wrap(async (req, res) => {
  if (Number(req.params.id) === req.user.id) throw new HttpError(400, 'Não pode desactivar a sua própria conta.');
  await query(`UPDATE usuarios SET ativo=$2 WHERE id=$1`, [req.params.id, req.body.ativo]);
  await audit(req, req.body.ativo ? 'activar_utilizador' : 'desactivar_utilizador', 'usuario', req.params.id);
  res.json({ ok: true });
}));

/* ---------- Produtos ---------- */
router.get('/produtos', wrap(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const w = ['true']; const p = [];
  if (req.query.publicacao) { p.push(req.query.publicacao); w.push(`p.publicacao=$${p.length}`); }
  if (req.query.loja_id) { p.push(Number(req.query.loja_id)); w.push(`p.loja_id=$${p.length}`); }
  if (req.query.q) { p.push(`%${req.query.q}%`); w.push(`(p.nome ILIKE $${p.length} OR p.modelo ILIKE $${p.length})`); }
  const where = w.join(' AND ');
  const total = (await query(`SELECT COUNT(*) FROM produtos p WHERE ${where}`, p)).rows[0].count;
  const rows = (await query(`${PRODUTO_BASE} WHERE ${where} ORDER BY (p.publicacao='pendente') DESC, p.criado_em DESC LIMIT ${limit} OFFSET ${offset}`, p)).rows;
  const ids = rows.map((r) => r.id);
  const extra = ids.length ? (await query(`SELECT id, publicacao, ativo, motivo_rejeicao, stock, stock_reservado FROM produtos WHERE id = ANY($1)`, [ids])).rows : [];
  const map = new Map(extra.map((e) => [e.id, e]));
  res.json({ itens: rows.map((r) => ({ ...serializarProduto(r), ...map.get(r.id) })), total, pagina: page, limite: limit });
}));
router.put('/produtos/:id/publicacao', validate(z.object({ publicacao: z.enum(['publicado', 'rejeitado', 'pendente']), motivo: z.string().trim().optional() })), wrap(async (req, res) => {
  const { publicacao, motivo } = req.body;
  if (publicacao === 'rejeitado' && !motivo) throw new HttpError(400, 'Indique o motivo da rejeição.');
  const p = (await query(
    `UPDATE produtos SET publicacao=$2, motivo_rejeicao=$3, atualizado_em=now() WHERE id=$1 RETURNING nome, loja_id`, [req.params.id, publicacao, motivo || null])).rows[0];
  if (!p) throw new HttpError(404, 'Produto não encontrado.');
  const lu = (await query(`SELECT usuario_id FROM lojas WHERE id=$1`, [p.loja_id])).rows[0];
  await notify(null, lu.usuario_id, `Produto ${publicacao}`, `${p.nome}${motivo ? ': ' + motivo : ''}`, 'produto', Number(req.params.id));
  await audit(req, `produto_${publicacao}`, 'produto', req.params.id, { motivo });
  res.json({ ok: true });
}));
router.put('/produtos/:id/destaque', validate(z.object({ destaque: z.boolean() })), wrap(async (req, res) => {
  await query(`UPDATE produtos SET destaque=$2 WHERE id=$1`, [req.params.id, req.body.destaque]);
  await audit(req, 'produto_destaque', 'produto', req.params.id, req.body);
  res.json({ ok: true });
}));

/* ---------- Marcas, categorias, planos, banners (CRUD simples) ---------- */
function crud(path, table, schema, cols, order = 'id') {
  router.get(`/${path}`, wrap(async (_req, res) => res.json((await query(`SELECT * FROM ${table} ORDER BY ${order}`)).rows)));
  router.post(`/${path}`, validate(schema), wrap(async (req, res) => {
    const vals = cols.map((c) => req.body[c] ?? null);
    const r = await query(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING *`, vals);
    await audit(req, `criar_${table}`, table, r.rows[0].id);
    res.status(201).json(r.rows[0]);
  }));
  router.put(`/${path}/:id`, validate(schema), wrap(async (req, res) => {
    const vals = [req.params.id, ...cols.map((c) => req.body[c] ?? null)];
    const r = await query(`UPDATE ${table} SET ${cols.map((c, i) => `${c}=$${i + 2}`).join(',')} WHERE id=$1 RETURNING *`, vals);
    if (!r.rows[0]) throw new HttpError(404, 'Registo não encontrado.');
    await audit(req, `editar_${table}`, table, req.params.id);
    res.json(r.rows[0]);
  }));
  router.delete(`/${path}/:id`, wrap(async (req, res) => {
    await query(`DELETE FROM ${table} WHERE id=$1`, [req.params.id]);
    await audit(req, `eliminar_${table}`, table, req.params.id);
    res.json({ ok: true });
  }));
}
crud('marcas', 'marcas', z.object({ nome: z.string().trim().min(1), logo_url: z.string().optional().nullable(), popular: z.boolean().default(false), ativo: z.boolean().default(true) }), ['nome', 'logo_url', 'popular', 'ativo'], 'nome');
crud('categorias', 'categorias', z.object({ nome: z.string().trim().min(1), ativo: z.boolean().default(true) }), ['nome', 'ativo'], 'nome');
crud('planos', 'planos', z.object({ nome: z.string().trim().min(1), mensalidade: z.coerce.number().min(0), comissao_pct: z.coerce.number().min(0).max(100), max_produtos: int.optional().nullable(), descricao: z.string().optional().nullable(), ativo: z.boolean().default(true) }), ['nome', 'mensalidade', 'comissao_pct', 'max_produtos', 'descricao', 'ativo'], 'mensalidade');
crud('banners', 'banners', z.object({ titulo: z.string().trim().min(1), subtitulo: z.string().optional().nullable(), imagem_url: z.string().optional().nullable(), produto_id: int.optional().nullable(), ordem: int.default(0), ativo: z.boolean().default(true) }), ['titulo', 'subtitulo', 'imagem_url', 'produto_id', 'ordem', 'ativo'], 'ordem');

/* ---------- Encomendas ---------- */
router.get('/encomendas', wrap(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const w = ['true']; const p = [];
  if (req.query.estado) { p.push(req.query.estado); w.push(`e.estado=$${p.length}`); }
  if (req.query.loja_id) { p.push(Number(req.query.loja_id)); w.push(`e.loja_id=$${p.length}`); }
  if (req.query.q) { p.push(`%${req.query.q}%`); w.push(`(e.codigo ILIKE $${p.length} OR u.nome ILIKE $${p.length} OR l.nome ILIKE $${p.length})`); }
  const where = w.join(' AND ');
  const total = (await query(`SELECT COUNT(*) FROM encomendas e JOIN usuarios u ON u.id=e.cliente_id JOIN lojas l ON l.id=e.loja_id WHERE ${where}`, p)).rows[0].count;
  const rows = (await query(
    `SELECT e.id,e.codigo,e.estado,e.total,e.criado_em,u.nome AS cliente,l.nome AS loja
       FROM encomendas e JOIN usuarios u ON u.id=e.cliente_id JOIN lojas l ON l.id=e.loja_id WHERE ${where} ORDER BY e.criado_em DESC LIMIT ${limit} OFFSET ${offset}`, p)).rows;
  res.json({ itens: rows, total, pagina: page, limite: limit });
}));
router.get('/encomendas/:id', wrap(async (req, res) => {
  const e = (await query(
    `SELECT e.*, u.nome AS cliente, u.telefone AS cliente_telefone, l.nome AS loja, k.codigo AS pedido_codigo, pr.nome AS provincia, m.nome AS municipio
       FROM encomendas e JOIN usuarios u ON u.id=e.cliente_id JOIN lojas l ON l.id=e.loja_id JOIN checkouts k ON k.id=e.checkout_id
       JOIN provincias pr ON pr.id=k.provincia_id JOIN municipios m ON m.id=k.municipio_id WHERE e.id=$1`, [req.params.id])).rows[0];
  if (!e) throw new HttpError(404, 'Encomenda não encontrada.');
  e.itens = (await query(`SELECT * FROM encomenda_itens WHERE encomenda_id=$1`, [e.id])).rows;
  e.eventos = (await query(`SELECT estado,nota,criado_em FROM encomenda_eventos WHERE encomenda_id=$1 ORDER BY id`, [e.id])).rows;
  res.json(e);
}));
router.put('/encomendas/:id/estado', validate(z.object({ estado: z.enum(['em_preparacao', 'enviada', 'entregue', 'concluida', 'cancelada']), nota: z.string().optional() })), wrap(async (req, res) => {
  const out = await mudarEstadoEncomenda({ encomendaId: req.params.id, admin: true, novoEstado: req.body.estado, nota: req.body.nota, usuarioId: req.user.id });
  await audit(req, 'admin_estado_encomenda', 'encomenda', req.params.id, req.body);
  res.json(out);
}));

/* ---------- Pagamentos e comissões ---------- */
router.get('/pagamentos', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const p = []; let w = 'true';
  if (req.query.estado) { p.push(req.query.estado); w = `p.estado=$1`; }
  res.json((await query(
    `SELECT p.id,p.estado,p.valor,p.metodo,p.simulado,p.criado_em,p.pago_em,p.referencia_externa,k.codigo AS pedido,u.nome AS cliente
       FROM pagamentos p JOIN checkouts k ON k.id=p.checkout_id JOIN usuarios u ON u.id=k.cliente_id WHERE ${w} ORDER BY p.id DESC LIMIT ${limit} OFFSET ${offset}`, p)).rows);
}));
router.get('/comissoes', wrap(async (req, res) => {
  const p = []; let w = 'true';
  if (req.query.estado) { p.push(req.query.estado); w = `c.estado=$1`; }
  res.json((await query(
    `SELECT c.*, l.nome AS loja, e.codigo AS encomenda FROM comissoes c JOIN lojas l ON l.id=c.loja_id JOIN encomendas e ON e.id=c.encomenda_id WHERE ${w} ORDER BY c.criado_em DESC LIMIT 300`, p)).rows);
}));
router.post('/comissoes/liquidar', validate(z.object({ ids: z.array(int).min(1) })), wrap(async (req, res) => {
  const r = await query(`UPDATE comissoes SET estado='liquidada' WHERE id = ANY($1) AND estado='pendente' RETURNING id`, [req.body.ids]);
  await audit(req, 'liquidar_comissoes', 'comissao', null, { ids: r.rows.map((x) => x.id) });
  res.json({ liquidadas: r.rowCount });
}));

/* ---------- Reclamações ---------- */
router.get('/reclamacoes', wrap(async (req, res) => {
  const p = []; let w = 'true';
  if (req.query.estado) { p.push(req.query.estado); w = 'r.estado=$1'; }
  res.json((await query(
    `SELECT r.*, u.nome AS cliente, u.telefone, e.codigo AS encomenda_codigo FROM reclamacoes r JOIN usuarios u ON u.id=r.cliente_id LEFT JOIN encomendas e ON e.id=r.encomenda_id
      WHERE ${w} ORDER BY (r.estado IN ('aberta','em_analise')) DESC, r.criado_em DESC LIMIT 200`, p)).rows);
}));
router.put('/reclamacoes/:id', validate(z.object({ estado: z.enum(['em_analise', 'resolvida', 'rejeitada']), resposta: z.string().trim().optional() })), wrap(async (req, res) => {
  const r = (await query(`UPDATE reclamacoes SET estado=$2, resposta=COALESCE($3,resposta), respondido_em=now() WHERE id=$1 RETURNING cliente_id, assunto`, [req.params.id, req.body.estado, req.body.resposta || null])).rows[0];
  if (!r) throw new HttpError(404, 'Reclamação não encontrada.');
  await notify(null, r.cliente_id, 'Resposta à sua reclamação', `${r.assunto}: ${req.body.resposta || req.body.estado}`, 'reclamacao', Number(req.params.id));
  await audit(req, 'reclamacao_' + req.body.estado, 'reclamacao', req.params.id);
  res.json({ ok: true });
}));

/* ---------- Relatórios financeiros ---------- */
router.get('/relatorios/financeiro', wrap(async (req, res) => {
  const de = req.query.de || new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const ate = req.query.ate || new Date().toISOString().slice(0, 10);
  const p = [de, ate];
  const rng = `e.criado_em >= $1::date AND e.criado_em < ($2::date + 1)`;
  const [tot, porLoja, porProv, dias] = await Promise.all([
    query(`SELECT COUNT(*) AS encomendas, COALESCE(SUM(e.total),0) AS gmv, COALESCE(SUM(c.valor_comissao) FILTER (WHERE c.estado<>'anulada'),0) AS comissoes
             FROM encomendas e LEFT JOIN comissoes c ON c.encomenda_id=e.id WHERE e.estado IN ${PAGOS} AND ${rng}`, p),
    query(`SELECT l.id, l.nome, COUNT(e.id) AS encomendas, COALESCE(SUM(e.total),0) AS vendas, COALESCE(SUM(c.valor_comissao) FILTER (WHERE c.estado<>'anulada'),0) AS comissoes,
                  COALESCE(SUM(c.valor_liquido) FILTER (WHERE c.estado<>'anulada'),0) AS a_pagar_loja
             FROM encomendas e JOIN lojas l ON l.id=e.loja_id LEFT JOIN comissoes c ON c.encomenda_id=e.id WHERE e.estado IN ${PAGOS} AND ${rng} GROUP BY l.id,l.nome ORDER BY vendas DESC`, p),
    query(`SELECT pr.nome AS provincia, COUNT(e.id) AS encomendas, COALESCE(SUM(e.total),0) AS vendas FROM encomendas e JOIN checkouts k ON k.id=e.checkout_id
             JOIN provincias pr ON pr.id=k.provincia_id WHERE e.estado IN ${PAGOS} AND ${rng} GROUP BY pr.nome ORDER BY vendas DESC`, p),
    query(`SELECT to_char(d::date,'YYYY-MM-DD') AS dia, COALESCE(x.n,0) AS encomendas, COALESCE(x.gmv,0) AS gmv
             FROM generate_series($1::date,$2::date,'1 day') d LEFT JOIN (SELECT e.criado_em::date AS dia, COUNT(*) n, SUM(e.total) gmv FROM encomendas e WHERE e.estado IN ${PAGOS} AND ${rng} GROUP BY 1) x ON x.dia=d::date ORDER BY d`, p),
  ]);
  res.json({ de, ate, totais: tot.rows[0], por_loja: porLoja.rows, por_provincia: porProv.rows, dias: dias.rows });
}));

/* ---------- Configurações ---------- */
router.get('/configuracoes', wrap(async (_req, res) => res.json((await query(`SELECT * FROM configuracoes ORDER BY chave`)).rows)));
router.put('/configuracoes/:chave', validate(z.object({ valor: z.string() })), wrap(async (req, res) => {
  if (req.params.chave === 'aprovacao_produtos' && !['manual', 'automatica'].includes(req.body.valor)) throw new HttpError(400, 'Valor inválido (manual | automatica).');
  const r = await query(`UPDATE configuracoes SET valor=$2 WHERE chave=$1 RETURNING *`, [req.params.chave, req.body.valor]);
  if (!r.rows[0]) throw new HttpError(404, 'Configuração desconhecida.');
  await audit(req, 'editar_configuracao', 'configuracao', req.params.chave, { valor: req.body.valor });
  res.json(r.rows[0]);
}));

/* ---------- Localizações (gestão) ---------- */
const nome = z.object({ nome: z.string().trim().min(1) });
router.post('/localizacoes/provincias', validate(nome.extend({ capital: z.string().optional() })), wrap(async (req, res) => {
  res.status(201).json((await query(`INSERT INTO provincias(nome,capital) VALUES($1,$2) RETURNING *`, [req.body.nome, req.body.capital || null])).rows[0]);
}));
router.put('/localizacoes/provincias/:id', validate(nome.extend({ capital: z.string().optional().nullable() })), wrap(async (req, res) => {
  res.json((await query(`UPDATE provincias SET nome=$2,capital=$3 WHERE id=$1 RETURNING *`, [req.params.id, req.body.nome, req.body.capital || null])).rows[0]);
}));
router.post('/localizacoes/municipios', validate(nome.extend({ provincia_id: int })), wrap(async (req, res) => {
  res.status(201).json((await query(`INSERT INTO municipios(provincia_id,nome) VALUES($1,$2) RETURNING *`, [req.body.provincia_id, req.body.nome])).rows[0]);
}));
router.put('/localizacoes/municipios/:id', validate(nome), wrap(async (req, res) => {
  res.json((await query(`UPDATE municipios SET nome=$2 WHERE id=$1 RETURNING *`, [req.params.id, req.body.nome])).rows[0]);
}));
router.delete('/localizacoes/municipios/:id', wrap(async (req, res) => { await query(`DELETE FROM municipios WHERE id=$1`, [req.params.id]); res.json({ ok: true }); }));
router.post('/localizacoes/comunas', validate(nome.extend({ municipio_id: int })), wrap(async (req, res) => {
  res.status(201).json((await query(`INSERT INTO comunas(municipio_id,nome) VALUES($1,$2) RETURNING *`, [req.body.municipio_id, req.body.nome])).rows[0]);
}));
router.put('/localizacoes/comunas/:id', validate(nome), wrap(async (req, res) => {
  res.json((await query(`UPDATE comunas SET nome=$2 WHERE id=$1 RETURNING *`, [req.params.id, req.body.nome])).rows[0]);
}));
router.delete('/localizacoes/comunas/:id', wrap(async (req, res) => { await query(`DELETE FROM comunas WHERE id=$1`, [req.params.id]); res.json({ ok: true }); }));

/* ---------- Auditoria e notificações ---------- */
router.get('/auditoria', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  res.json((await query(`SELECT a.*, u.nome AS utilizador FROM auditoria a LEFT JOIN usuarios u ON u.id=a.usuario_id ORDER BY a.id DESC LIMIT ${limit} OFFSET ${offset}`)).rows);
}));
router.get('/notificacoes', wrap(async (req, res) => {
  const itens = (await query(`SELECT * FROM notificacoes WHERE usuario_id=$1 ORDER BY criado_em DESC LIMIT 100`, [req.user.id])).rows;
  res.json({ itens, nao_lidas: itens.filter((n) => !n.lida).length });
}));
router.post('/notificacoes/ler', wrap(async (req, res) => { await query(`UPDATE notificacoes SET lida=true WHERE usuario_id=$1`, [req.user.id]); res.json({ ok: true }); }));

module.exports = router;
