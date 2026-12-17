const router = require('express').Router();
const { query } = require('../db');
const { wrap, HttpError, absUrl, pageParams } = require('../utils/http');
const { optionalAuth } = require('../middleware/auth');
const { PRODUTO_BASE, VISIVEL, serializarProduto } = require('../utils/sql');

const lista = async (where, params, order, limit) =>
  (await query(`${PRODUTO_BASE} WHERE ${VISIVEL} ${where ? 'AND ' + where : ''} ORDER BY ${order} LIMIT ${limit}`, params)).rows.map(serializarProduto);

router.get('/home', optionalAuth, wrap(async (req, res) => {
  const [banners, destaques, recentes, vendidos, ofertas, marcas] = await Promise.all([
    query(`SELECT id,titulo,subtitulo,imagem_url,produto_id FROM banners WHERE ativo ORDER BY ordem,id`),
    lista('p.destaque', [], 'p.atualizado_em DESC', 10),
    lista('', [], 'p.criado_em DESC', 10),
    lista(`p.id IN (SELECT produto_id FROM (SELECT ei.produto_id, SUM(ei.quantidade) q FROM encomenda_itens ei
        JOIN encomendas e ON e.id=ei.encomenda_id WHERE e.estado NOT IN ('aguarda_pagamento','cancelada','pagamento_falhado')
        GROUP BY ei.produto_id ORDER BY q DESC LIMIT 10) t)`, [], 'p.criado_em DESC', 10),
    lista('p.preco_promocional IS NOT NULL AND p.preco_promocional < p.preco', [], '(p.preco - p.preco_promocional) DESC', 10),
    query(`SELECT m.id, m.nome, m.logo_url, (SELECT COUNT(*) FROM produtos p JOIN lojas l ON l.id=p.loja_id WHERE p.marca_id=m.id AND ${VISIVEL}) AS total
             FROM marcas m WHERE m.ativo ORDER BY m.popular DESC, m.nome`),
  ]);
  let sugestoes = [];
  if (req.user) {
    sugestoes = await lista(
      `p.marca_id IN (SELECT p2.marca_id FROM favoritos f JOIN produtos p2 ON p2.id=f.produto_id WHERE f.usuario_id=$1
          UNION SELECT p3.marca_id FROM encomenda_itens ei JOIN encomendas e ON e.id=ei.encomenda_id JOIN produtos p3 ON p3.id=ei.produto_id WHERE e.cliente_id=$1)
       AND p.id NOT IN (SELECT produto_id FROM favoritos WHERE usuario_id=$1)`, [req.user.id], 'p.criado_em DESC', 10);
  }
  res.json({
    banners: banners.rows.map((b) => ({ ...b, imagem_url: absUrl(b.imagem_url) })),
    destaques, recentes, mais_vendidos: vendidos, ofertas,
    marcas: marcas.rows.map((m) => ({ ...m, logo_url: absUrl(m.logo_url) })),
    sugestoes: sugestoes.length ? sugestoes : destaques,
  });
}));

router.get('/products', wrap(async (req, res) => {
  const q = req.query;
  const { page, limit, offset } = pageParams(q);
  const w = [VISIVEL]; const p = [];
  const add = (sql, v) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
  if (q.q) { p.push(`%${q.q}%`); w.push(`(p.nome ILIKE $${p.length} OR p.modelo ILIKE $${p.length} OR m.nome ILIKE $${p.length})`); }
  if (q.marca_id) add('p.marca_id = ?', Number(q.marca_id));
  if (q.categoria_id) add('p.categoria_id = ?', Number(q.categoria_id));
  if (q.loja_id) add('p.loja_id = ?', Number(q.loja_id));
  if (q.estado && ['novo', 'usado', 'recondicionado'].includes(q.estado)) add('p.estado_equipamento = ?', q.estado);
  if (q.min_preco) add(`(CASE WHEN p.preco_promocional IS NOT NULL AND p.preco_promocional < p.preco THEN p.preco_promocional ELSE p.preco END) >= ?`, Number(q.min_preco));
  if (q.max_preco) add(`(CASE WHEN p.preco_promocional IS NOT NULL AND p.preco_promocional < p.preco THEN p.preco_promocional ELSE p.preco END) <= ?`, Number(q.max_preco));
  if (q.ram) add('p.ram_gb = ?', Number(q.ram));
  if (q.armazenamento) add('p.armazenamento_gb = ?', Number(q.armazenamento));
  if (q.provincia_id) add('l.provincia_id = ?', Number(q.provincia_id));
  if (q.municipio_id) add('l.municipio_id = ?', Number(q.municipio_id));
  if (q.promocao === '1') w.push('p.preco_promocional IS NOT NULL AND p.preco_promocional < p.preco');
  if (q.destaque === '1') w.push('p.destaque');
  if (q.disponivel === '1') w.push('(p.stock - p.stock_reservado) > 0');
  const ordem = {
    recentes: 'p.criado_em DESC', preco_asc: 'preco_final ASC', preco_desc: 'preco_final DESC',
    promocao: '(p.preco - COALESCE(p.preco_promocional, p.preco)) DESC',
    vendidos: `(SELECT COALESCE(SUM(ei.quantidade),0) FROM encomenda_itens ei JOIN encomendas e ON e.id=ei.encomenda_id WHERE ei.produto_id=p.id AND e.estado NOT IN ('aguarda_pagamento','cancelada','pagamento_falhado')) DESC`,
  }[q.ordenar] || 'p.criado_em DESC';
  const where = w.join(' AND ');
  const total = (await query(`SELECT COUNT(*) FROM produtos p JOIN marcas m ON m.id=p.marca_id JOIN lojas l ON l.id=p.loja_id WHERE ${where}`, p)).rows[0].count;
  const rows = (await query(`${PRODUTO_BASE} WHERE ${where} ORDER BY ${ordem}, p.id DESC LIMIT ${limit} OFFSET ${offset}`, p)).rows.map(serializarProduto);
  res.json({ itens: rows, total, pagina: page, limite: limit });
}));

router.get('/products/:id', optionalAuth, wrap(async (req, res) => {
  const r = await query(`${PRODUTO_BASE} WHERE p.id=$1 AND ${VISIVEL}`, [req.params.id]);
  if (!r.rows[0]) throw new HttpError(404, 'Produto não encontrado.');
  const prod = serializarProduto(r.rows[0]);
  if (req.user) {
    prod.favorito = !!(await query(`SELECT 1 FROM favoritos WHERE usuario_id=$1 AND produto_id=$2`, [req.user.id, prod.id])).rows[0];
  }
  prod.semelhantes = (await query(`${PRODUTO_BASE} WHERE ${VISIVEL} AND p.id<>$1 AND (p.marca_id=$2 OR p.loja_id=$3) ORDER BY p.criado_em DESC LIMIT 6`,
    [prod.id, prod.marca_id, prod.loja_id])).rows.map(serializarProduto);
  res.json(prod);
}));

router.get('/brands', wrap(async (_req, res) => {
  res.json((await query(`SELECT id,nome,logo_url,popular FROM marcas WHERE ativo ORDER BY popular DESC, nome`)).rows.map((m) => ({ ...m, logo_url: absUrl(m.logo_url) })));
}));
router.get('/categories', wrap(async (_req, res) => {
  res.json((await query(`SELECT id,nome FROM categorias WHERE ativo ORDER BY nome`)).rows);
}));
router.get('/lojas/:id', wrap(async (req, res) => {
  const r = await query(
    `SELECT l.id,l.nome,l.descricao,l.logo_url,l.foto_url,l.endereco,pr.nome AS provincia,mu.nome AS municipio
       FROM lojas l JOIN provincias pr ON pr.id=l.provincia_id JOIN municipios mu ON mu.id=l.municipio_id
      WHERE l.id=$1 AND l.estado='aprovada'`, [req.params.id]);
  if (!r.rows[0]) throw new HttpError(404, 'Loja não encontrada.');
  res.json({ ...r.rows[0], logo_url: absUrl(r.rows[0].logo_url), foto_url: absUrl(r.rows[0].foto_url) });
}));
module.exports = router;
