const router = require('express').Router();
const { z } = require('zod');
const { query, tx } = require('../db');
const { wrap, validate, HttpError, absUrl, pageParams } = require('../utils/http');
const { authenticate, requireRole } = require('../middleware/auth');
const { PRODUTO_BASE, VISIVEL, serializarProduto } = require('../utils/sql');
const { detalheCheckout, mudarEstadoEncomenda } = require('../services/orders');
const { notifyAdmins } = require('../services/audit');

router.use(authenticate, requireRole('cliente'));

/* ---------- Endereços ---------- */
const endSchema = z.object({
  rotulo: z.string().trim().min(1).default('Casa'), destinatario: z.string().trim().min(2),
  telefone: z.string().trim().regex(/^\+?\d{9,15}$/, 'Telefone inválido.'),
  provincia_id: z.coerce.number().int(), municipio_id: z.coerce.number().int(),
  comuna_id: z.coerce.number().int().optional().nullable(),
  bairro: z.string().trim().optional().nullable(), referencia: z.string().trim().optional().nullable(),
  principal: z.boolean().optional(),
});
const ENDERECO_SQL = `SELECT e.*, p.nome AS provincia, m.nome AS municipio, c.nome AS comuna
  FROM clientes_enderecos e JOIN provincias p ON p.id=e.provincia_id JOIN municipios m ON m.id=e.municipio_id LEFT JOIN comunas c ON c.id=e.comuna_id`;

async function validarLocal(c, b) {
  const m = (await c.query(`SELECT 1 FROM municipios WHERE id=$1 AND provincia_id=$2`, [b.municipio_id, b.provincia_id])).rows[0];
  if (!m) throw new HttpError(400, 'O município não pertence à província indicada.');
  if (b.comuna_id && !(await c.query(`SELECT 1 FROM comunas WHERE id=$1 AND municipio_id=$2`, [b.comuna_id, b.municipio_id])).rows[0]) {
    throw new HttpError(400, 'A comuna não pertence ao município indicado.');
  }
}
router.get('/enderecos', wrap(async (req, res) => {
  res.json((await query(`${ENDERECO_SQL} WHERE e.usuario_id=$1 ORDER BY e.principal DESC, e.id`, [req.user.id])).rows);
}));
router.post('/enderecos', validate(endSchema), wrap(async (req, res) => {
  const b = req.body;
  const id = await tx(async (c) => {
    await validarLocal(c, b);
    const first = !(await c.query(`SELECT 1 FROM clientes_enderecos WHERE usuario_id=$1`, [req.user.id])).rows[0];
    const principal = b.principal || first;
    if (principal) await c.query(`UPDATE clientes_enderecos SET principal=false WHERE usuario_id=$1`, [req.user.id]);
    return (await c.query(
      `INSERT INTO clientes_enderecos(usuario_id,rotulo,destinatario,telefone,provincia_id,municipio_id,comuna_id,bairro,referencia,principal)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [req.user.id, b.rotulo, b.destinatario, b.telefone, b.provincia_id, b.municipio_id, b.comuna_id || null, b.bairro || null, b.referencia || null, principal])).rows[0].id;
  });
  res.status(201).json((await query(`${ENDERECO_SQL} WHERE e.id=$1`, [id])).rows[0]);
}));
router.put('/enderecos/:id', validate(endSchema), wrap(async (req, res) => {
  const b = req.body;
  await tx(async (c) => {
    await validarLocal(c, b);
    if (b.principal) await c.query(`UPDATE clientes_enderecos SET principal=false WHERE usuario_id=$1`, [req.user.id]);
    const r = await c.query(
      `UPDATE clientes_enderecos SET rotulo=$3,destinatario=$4,telefone=$5,provincia_id=$6,municipio_id=$7,comuna_id=$8,bairro=$9,referencia=$10,principal=COALESCE($11,principal)
        WHERE id=$1 AND usuario_id=$2 RETURNING id`,
      [req.params.id, req.user.id, b.rotulo, b.destinatario, b.telefone, b.provincia_id, b.municipio_id, b.comuna_id || null, b.bairro || null, b.referencia || null, b.principal ?? null]);
    if (!r.rows[0]) throw new HttpError(404, 'Endereço não encontrado.');
  });
  res.json((await query(`${ENDERECO_SQL} WHERE e.id=$1`, [req.params.id])).rows[0]);
}));
router.delete('/enderecos/:id', wrap(async (req, res) => {
  await query(`DELETE FROM clientes_enderecos WHERE id=$1 AND usuario_id=$2`, [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

/* ---------- Carrinho ---------- */
async function carrinho(userId) {
  const rows = (await query(
    `SELECT ci.quantidade, x.* FROM carrinho_itens ci JOIN LATERAL (${PRODUTO_BASE} WHERE p.id=ci.produto_id) x ON true
      WHERE ci.usuario_id=$1 ORDER BY ci.produto_id`, [userId])).rows;
  const itens = rows.map((r) => {
    const { quantidade, ...p } = r;
    const prod = serializarProduto(p);
    return { produto: prod, quantidade, total: prod.preco_final * quantidade, disponivel_ok: prod.disponivel >= quantidade };
  });
  const subtotal = itens.reduce((s, i) => s + i.total, 0);
  return { itens, subtotal, quantidade_total: itens.reduce((s, i) => s + i.quantidade, 0) };
}
router.get('/carrinho', wrap(async (req, res) => res.json(await carrinho(req.user.id))));
router.put('/carrinho/:produtoId', validate(z.object({ quantidade: z.coerce.number().int().min(0).max(20) })), wrap(async (req, res) => {
  const { quantidade } = req.body;
  if (quantidade === 0) {
    await query(`DELETE FROM carrinho_itens WHERE usuario_id=$1 AND produto_id=$2`, [req.user.id, req.params.produtoId]);
  } else {
    const p = (await query(`SELECT (p.stock - p.stock_reservado) AS disp FROM produtos p JOIN lojas l ON l.id=p.loja_id WHERE p.id=$1 AND ${VISIVEL}`, [req.params.produtoId])).rows[0];
    if (!p) throw new HttpError(404, 'Produto indisponível.');
    if (p.disp < quantidade) throw new HttpError(409, `Só existem ${p.disp} unidade(s) disponíveis.`);
    await query(
      `INSERT INTO carrinho_itens(usuario_id,produto_id,quantidade) VALUES($1,$2,$3)
       ON CONFLICT (usuario_id,produto_id) DO UPDATE SET quantidade=EXCLUDED.quantidade`, [req.user.id, req.params.produtoId, quantidade]);
  }
  res.json(await carrinho(req.user.id));
}));
router.delete('/carrinho', wrap(async (req, res) => {
  await query(`DELETE FROM carrinho_itens WHERE usuario_id=$1`, [req.user.id]);
  res.json(await carrinho(req.user.id));
}));

/* ---------- Favoritos ---------- */
router.get('/favoritos', wrap(async (req, res) => {
  const rows = (await query(`${PRODUTO_BASE} WHERE ${VISIVEL} AND p.id IN (SELECT produto_id FROM favoritos WHERE usuario_id=$1)`, [req.user.id])).rows;
  res.json(rows.map(serializarProduto));
}));
router.put('/favoritos/:produtoId', wrap(async (req, res) => {
  await query(`INSERT INTO favoritos(usuario_id,produto_id) VALUES($1,$2) ON CONFLICT DO NOTHING`, [req.user.id, req.params.produtoId]);
  res.json({ favorito: true });
}));
router.delete('/favoritos/:produtoId', wrap(async (req, res) => {
  await query(`DELETE FROM favoritos WHERE usuario_id=$1 AND produto_id=$2`, [req.user.id, req.params.produtoId]);
  res.json({ favorito: false });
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

/* ---------- Encomendas ---------- */
router.get('/encomendas', wrap(async (req, res) => {
  const { limit, offset } = pageParams(req.query);
  const rows = (await query(
    `SELECT e.id,e.codigo,e.estado,e.total,e.criado_em,l.nome AS loja_nome,
            (SELECT COALESCE(json_agg(json_build_object('nome',i.nome,'quantidade',i.quantidade,'imagem_url',i.imagem_url)),'[]') FROM encomenda_itens i WHERE i.encomenda_id=e.id) AS itens
       FROM encomendas e JOIN lojas l ON l.id=e.loja_id
      WHERE e.cliente_id=$1
      ORDER BY e.criado_em DESC LIMIT ${limit} OFFSET ${offset}`, [req.user.id])).rows;
  res.json(rows.map((r) => ({ ...r, itens: r.itens.map((i) => ({ ...i, imagem_url: absUrl(i.imagem_url) })) })));
}));
router.get('/encomendas/:id', wrap(async (req, res) => {
  const e = (await query(
    `SELECT e.*, l.nome AS loja_nome, l.telefone AS loja_telefone, k.codigo AS pedido_codigo, k.destinatario, k.telefone, k.bairro, k.referencia,
            p.nome AS provincia, m.nome AS municipio, c.nome AS comuna,
            en.estado AS entrega_estado, en.codigo_rastreio, en.previsao
       FROM encomendas e JOIN lojas l ON l.id=e.loja_id JOIN checkouts k ON k.id=e.checkout_id
       JOIN provincias p ON p.id=k.provincia_id JOIN municipios m ON m.id=k.municipio_id LEFT JOIN comunas c ON c.id=k.comuna_id
       LEFT JOIN entregas en ON en.encomenda_id=e.id
      WHERE e.id=$1 AND e.cliente_id=$2`, [req.params.id, req.user.id])).rows[0];
  if (!e) throw new HttpError(404, 'Encomenda não encontrada.');
  e.itens = (await query(`SELECT * FROM encomenda_itens WHERE encomenda_id=$1`, [e.id])).rows.map((i) => ({ ...i, imagem_url: absUrl(i.imagem_url) }));
  e.eventos = (await query(`SELECT estado,nota,criado_em FROM encomenda_eventos WHERE encomenda_id=$1 ORDER BY id`, [e.id])).rows;
  res.json(e);
}));
router.post('/encomendas/:id/confirmar-recebimento', wrap(async (req, res) => {
  const e = (await query(`SELECT id,loja_id,estado FROM encomendas WHERE id=$1 AND cliente_id=$2`, [req.params.id, req.user.id])).rows[0];
  if (!e) throw new HttpError(404, 'Encomenda não encontrada.');
  if (e.estado === 'enviada') await mudarEstadoEncomenda({ encomendaId: e.id, admin: true, novoEstado: 'entregue', usuarioId: req.user.id, nota: 'Recebimento confirmado pelo cliente' });
  res.json(await mudarEstadoEncomenda({ encomendaId: e.id, admin: true, novoEstado: 'concluida', usuarioId: req.user.id, nota: 'Recebimento confirmado pelo cliente' }));
}));

/* ---------- Reclamações e suporte ---------- */
router.get('/reclamacoes', wrap(async (req, res) => {
  res.json((await query(`SELECT r.*, e.codigo AS encomenda_codigo FROM reclamacoes r LEFT JOIN encomendas e ON e.id=r.encomenda_id WHERE r.cliente_id=$1 ORDER BY r.criado_em DESC`, [req.user.id])).rows);
}));
router.post('/reclamacoes', validate(z.object({ encomenda_id: z.coerce.number().int().optional().nullable(), assunto: z.string().trim().min(3), mensagem: z.string().trim().min(10) })),
  wrap(async (req, res) => {
    const b = req.body;
    if (b.encomenda_id) {
      const ok = (await query(`SELECT 1 FROM encomendas WHERE id=$1 AND cliente_id=$2`, [b.encomenda_id, req.user.id])).rows[0];
      if (!ok) throw new HttpError(404, 'Encomenda não encontrada.');
    }
    const r = (await query(`INSERT INTO reclamacoes(cliente_id,encomenda_id,assunto,mensagem) VALUES($1,$2,$3,$4) RETURNING *`, [req.user.id, b.encomenda_id || null, b.assunto, b.mensagem])).rows[0];
    await notifyAdmins(null, 'Nova reclamação', b.assunto, 'reclamacao', r.id);
    res.status(201).json(r);
  }));

module.exports = router;
