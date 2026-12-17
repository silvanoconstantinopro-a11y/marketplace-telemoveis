const crypto = require('crypto');
const { query, tx } = require('../db');
const config = require('../config');
const { HttpError } = require('../utils/http');
const stock = require('./stock');
const { getSetting } = require('./config');
const { notify, notifyAdmins } = require('./audit');
const orders = require('./orders');

/* ---------- Prestador real (LIVE) ----------
   Adaptador genérico. Ajuste endpoint, campos e autenticação à documentação do prestador
   autorizado de Multicaixa Express contratado. */
async function cobrarNoPrestador(checkout, pagamento) {
  if (!config.paymentProviderUrl || !config.paymentProviderKey) {
    throw new HttpError(503, 'Prestador de pagamentos não configurado (PAYMENT_PROVIDER_URL / PAYMENT_PROVIDER_KEY).');
  }
  const res = await fetch(`${config.paymentProviderUrl.replace(/\/$/, '')}/charges`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.paymentProviderKey}` },
    body: JSON.stringify({
      reference: checkout.codigo,
      amount: checkout.total,
      currency: 'AOA',
      method: 'multicaixa_express',
      phone: checkout.telefone,
      callback_url: `${config.publicUrl}/api/payments/webhook`,
      idempotency_key: pagamento.chave_idempotencia,
    }),
  });
  if (!res.ok) throw new HttpError(502, 'O prestador de pagamentos recusou o pedido. Tente novamente.');
  const data = await res.json();
  return data.id || data.transaction_id || null;
}

/** Inicia pagamento (idempotente por checkout: reutiliza um pagamento pendente). */
async function iniciarPagamento(userId, checkoutId) {
  const ck = (await query(`SELECT * FROM checkouts WHERE id=$1 AND cliente_id=$2`, [checkoutId, userId])).rows[0];
  if (!ck) throw new HttpError(404, 'Pedido não encontrado.');
  if (ck.estado === 'pago') throw new HttpError(409, 'Este pedido já foi pago.');
  if (ck.estado !== 'aguarda_pagamento') throw new HttpError(409, 'Este pedido já não aceita pagamento.');
  if (new Date(ck.reserva_expira_em) < new Date()) throw new HttpError(409, 'A reserva expirou. Refaça o pedido.');

  const existente = (await query(`SELECT * FROM pagamentos WHERE checkout_id=$1 AND estado='pendente' ORDER BY id DESC LIMIT 1`, [checkoutId])).rows[0];
  if (existente) return existente;

  const simulado = config.paymentMode === 'SIMULATED';
  const chave = crypto.randomUUID();
  const pg = (await query(
    `INSERT INTO pagamentos(checkout_id,valor,simulado,chave_idempotencia,processar_em)
     VALUES($1,$2,$3,$4, CASE WHEN $3 THEN now() + ($5 || ' seconds')::interval ELSE NULL END) RETURNING *`,
    [checkoutId, ck.total, simulado, chave, String(config.paymentSimSeconds)])).rows[0];
  if (simulado) {
    require('./workers').agendarSimulados(config.paymentSimSeconds * 1000 + 100);
  } else {
    try {
      const ref = await cobrarNoPrestador(ck, pg);
      await query(`UPDATE pagamentos SET referencia_externa=$2 WHERE id=$1`, [pg.id, ref]);
    } catch (e) {
      await query(`UPDATE pagamentos SET estado='falhado' WHERE id=$1`, [pg.id]);
      throw e;
    }
  }
  return pg;
}

/** Confirma pagamento: encomendas pagas, stock reservado → saída, comissões, entregas, notificações. Idempotente. */
async function confirmarPagamento(pagamentoId, referencia) {
  return tx(async (c) => {
    const pg = (await c.query(`SELECT * FROM pagamentos WHERE id=$1 FOR UPDATE`, [pagamentoId])).rows[0];
    if (!pg || pg.estado === 'pago') return pg;
    const ck = (await c.query(`SELECT * FROM checkouts WHERE id=$1 FOR UPDATE`, [pg.checkout_id])).rows[0];

    if (pg.estado !== 'pendente' || ck.estado !== 'aguarda_pagamento') {
      // Confirmação tardia (reserva já libertada): regista e alerta o admin para reembolso/resolução manual.
      await c.query(`UPDATE pagamentos SET estado='pago', pago_em=now(), referencia_externa=COALESCE($2,referencia_externa) WHERE id=$1`, [pg.id, referencia || null]);
      await notifyAdmins(c, 'Pagamento tardio', `Pagamento recebido para o pedido ${ck.codigo} depois de a reserva ter sido libertada. Verifique reembolso.`, 'pagamento_tardio', ck.id);
      return { ...pg, estado: 'pago', tardio: true };
    }

    await c.query(`UPDATE pagamentos SET estado='pago', pago_em=now(), referencia_externa=COALESCE($2,referencia_externa) WHERE id=$1`, [pg.id, referencia || null]);
    await c.query(`UPDATE checkouts SET estado='pago' WHERE id=$1`, [ck.id]);

    const comissaoPadrao = Number(await getSetting(c, 'comissao_padrao_pct', 5));
    const encs = (await c.query(
      `SELECT e.*, l.usuario_id AS loja_usuario, l.comissao_pct AS loja_pct, pl.comissao_pct AS plano_pct, l.nome AS loja_nome
         FROM encomendas e JOIN lojas l ON l.id=e.loja_id LEFT JOIN planos pl ON pl.id=l.plano_id
        WHERE e.checkout_id=$1 ORDER BY e.id`, [ck.id])).rows;
    for (const e of encs) {
      await c.query(`UPDATE encomendas SET estado='paga', atualizado_em=now() WHERE id=$1`, [e.id]);
      await c.query(`INSERT INTO encomenda_eventos(encomenda_id,estado,nota) VALUES($1,'paga','Pagamento confirmado')`, [e.id]);
      const itens = (await c.query(`SELECT produto_id, quantidade FROM encomenda_itens WHERE encomenda_id=$1 ORDER BY produto_id`, [e.id])).rows;
      for (const it of itens) {
        const p = await stock.confirmarSaida(c, it.produto_id, it.quantidade, e.id);
        const disp = p.stock - p.stock_reservado;
        if (disp <= 0) await notify(c, e.loja_usuario, 'Produto esgotado', `${p.nome} ficou sem stock.`, 'stock', it.produto_id);
        else if (disp <= p.stock_minimo) await notify(c, e.loja_usuario, 'Stock baixo', `${p.nome}: restam ${disp} unidade(s).`, 'stock', it.produto_id);
      }
      const pct = e.loja_pct ?? e.plano_pct ?? comissaoPadrao;
      const valorCom = Math.round(e.subtotal * pct) / 100;
      await c.query(
        `INSERT INTO comissoes(encomenda_id,loja_id,valor_venda,percentagem,valor_comissao,valor_liquido) VALUES($1,$2,$3,$4,$5,$6)
         ON CONFLICT (encomenda_id) DO NOTHING`, [e.id, e.loja_id, e.subtotal, pct, valorCom, e.total - valorCom]);
      await c.query(
        `INSERT INTO entregas(encomenda_id,responsavel,previsao) VALUES($1,'loja', CURRENT_DATE + $2::int) ON CONFLICT DO NOTHING`, [e.id, e.prazo_dias || 3]);
      await notify(c, e.loja_usuario, 'Nova encomenda paga', `Encomenda ${e.codigo} no valor de ${e.total} Kz. Comece a preparar.`, 'encomenda', e.id);
    }
    await notify(c, ck.cliente_id, 'Pagamento realizado com sucesso', `Pedido ${ck.codigo} pago (${ck.total} Kz).`, 'pedido', ck.id);
    return { ...pg, estado: 'pago' };
  });
}

async function falharPagamento(pagamentoId, motivo) {
  const r = await query(`UPDATE pagamentos SET estado='falhado' WHERE id=$1 AND estado='pendente' RETURNING checkout_id`, [pagamentoId]);
  if (r.rows[0]) {
    const ck = (await query(`SELECT cliente_id, codigo FROM checkouts WHERE id=$1`, [r.rows[0].checkout_id])).rows[0];
    await notify(null, ck.cliente_id, 'Pagamento recusado', `${motivo || 'O pagamento não foi autorizado.'} Pode tentar novamente enquanto a reserva estiver activa.`, 'pedido', r.rows[0].checkout_id);
  }
}

/** Confirma pagamentos simulados cujo prazo (5 s) terminou. Devolve quantos continuam pendentes (ainda não vencidos). */
async function processarSimulados() {
  const r = await query(
    `SELECT id FROM pagamentos WHERE estado='pendente' AND simulado AND processar_em <= now() ORDER BY id LIMIT 20`);
  for (const row of r.rows) {
    try { await confirmarPagamento(row.id, `SIM-${row.id}`); } catch (e) { console.error('pagamento simulado falhou', e.message); }
  }
  const p = await query(`SELECT COUNT(*) AS n FROM pagamentos WHERE estado='pendente' AND simulado`);
  return Number(p.rows[0].n);
}

function verificarAssinatura(rawBody, assinatura) {
  if (!config.paymentWebhookSecret || !assinatura) return false;
  const esperado = crypto.createHmac('sha256', config.paymentWebhookSecret).update(rawBody).digest('hex');
  const a = Buffer.from(esperado), b = Buffer.from(String(assinatura));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { iniciarPagamento, confirmarPagamento, falharPagamento, processarSimulados, verificarAssinatura };
