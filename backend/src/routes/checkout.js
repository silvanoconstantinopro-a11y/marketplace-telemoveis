const router = require('express').Router();
const { z } = require('zod');
const { query, tx } = require('../db');
const config = require('../config');
const { wrap, validate, HttpError } = require('../utils/http');
const { authenticate, requireRole } = require('../middleware/auth');
const orders = require('../services/orders');
const payments = require('../services/payments');
const { audit } = require('../services/audit');

/** Webhook do prestador real (LIVE). Assinatura HMAC-SHA256 no cabeçalho x-signature. */
router.post('/payments/webhook', wrap(async (req, res) => {
  if (config.paymentMode !== 'LIVE') throw new HttpError(404, 'Não disponível.');
  if (!payments.verificarAssinatura(req.rawBody || Buffer.from(''), req.headers['x-signature'])) {
    throw new HttpError(401, 'Assinatura inválida.');
  }
  const { reference, status, transaction_id: tid } = req.body || {};
  const ck = (await query(`SELECT id FROM checkouts WHERE codigo=$1`, [reference])).rows[0];
  if (!ck) throw new HttpError(404, 'Pedido desconhecido.');
  const pg = (await query(`SELECT id FROM pagamentos WHERE checkout_id=$1 ORDER BY id DESC LIMIT 1`, [ck.id])).rows[0];
  if (!pg) throw new HttpError(404, 'Pagamento desconhecido.');
  if (status === 'paid') await payments.confirmarPagamento(pg.id, tid);
  else if (status === 'failed') await payments.falharPagamento(pg.id, 'Recusado pelo prestador.');
  res.json({ ok: true });
}));

router.use('/checkout', authenticate, requireRole('cliente'));

router.post('/checkout', validate(z.object({ endereco_id: z.coerce.number().int() })), wrap(async (req, res) => {
  const ck = await orders.criarCheckout(req.user.id, req.body.endereco_id);
  await audit(req, 'criar_checkout', 'checkout', ck.id, { total: ck.total });
  res.status(201).json(ck);
}));

router.get('/checkout/:id', wrap(async (req, res) => res.json(await orders.detalheCheckout(req.params.id, req.user.id))));

/** Botão "Pagar": cria o pagamento. No modo SIMULATED, confirma sozinho ao fim de PAYMENT_SIMULATION_SECONDS. */
router.post('/checkout/:id/pagar', wrap(async (req, res) => {
  const pg = await payments.iniciarPagamento(req.user.id, req.params.id);
  res.status(202).json({
    pagamento_id: pg.id, estado: pg.estado, simulado: pg.simulado,
    segundos: pg.simulado ? config.paymentSimSeconds : null,
    modo: config.paymentMode,
    mensagem: pg.simulado ? 'Modo demonstração: nenhum valor será cobrado.' : 'Autorize o pagamento na sua aplicação Multicaixa Express.',
  });
}));

/** Estado do pagamento (a app faz polling a cada ~1 s). */
router.get('/checkout/:id/pagamento', wrap(async (req, res) => {
  const ck = (await query(`SELECT id,estado,codigo,total FROM checkouts WHERE id=$1 AND cliente_id=$2`, [req.params.id, req.user.id])).rows[0];
  if (!ck) throw new HttpError(404, 'Pedido não encontrado.');
  const pg = (await query(`SELECT id,estado,simulado,pago_em FROM pagamentos WHERE checkout_id=$1 ORDER BY id DESC LIMIT 1`, [ck.id])).rows[0] || null;
  res.json({ checkout_estado: ck.estado, codigo: ck.codigo, total: ck.total, pagamento: pg });
}));

router.post('/checkout/:id/cancelar', wrap(async (req, res) => {
  const ok = await tx(async (c) => {
    const own = (await c.query(`SELECT 1 FROM checkouts WHERE id=$1 AND cliente_id=$2`, [req.params.id, req.user.id])).rows[0];
    if (!own) throw new HttpError(404, 'Pedido não encontrado.');
    return orders.libertarCheckout(c, req.params.id, 'cancelado', 'Cancelado pelo cliente');
  });
  if (!ok) throw new HttpError(409, 'Este pedido já não pode ser cancelado.');
  res.json({ ok: true });
}));

module.exports = router;
