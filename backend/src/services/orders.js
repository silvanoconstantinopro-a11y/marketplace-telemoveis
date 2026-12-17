const crypto = require('crypto');
const { query, tx } = require('../db');
const { HttpError } = require('../utils/http');
const stock = require('./stock');
const { getSetting, reservaMinutos } = require('./config');
const { notify } = require('./audit');
const cfg = require('../config');

const rnd = (n) => crypto.randomBytes(8).toString('hex').toUpperCase().slice(0, n);
const codigoCheckout = () => `PED-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${rnd(5)}`;
const codigoEncomenda = () => `ENC-${rnd(8)}`;
const precoEfectivo = (p) => (p.preco_promocional != null && p.preco_promocional < p.preco ? p.preco_promocional : p.preco);

async function taxaEntrega(c, lojaId, provId, munId) {
  const zonas = (await c.query(`SELECT * FROM zonas_entrega WHERE loja_id=$1`, [lojaId])).rows;
  if (!zonas.length) {
    return { taxa: Number(await getSetting(c, 'taxa_entrega_padrao', cfg.taxaEntregaPadrao)), prazo: 3 };
  }
  const z = zonas.find((x) => x.municipio_id === munId) || zonas.find((x) => x.provincia_id === provId && x.municipio_id == null);
  if (!z) return null;
  return { taxa: z.taxa, prazo: z.prazo_dias };
}

/** Cria checkout a partir do carrinho: valida, calcula entrega, reserva stock de forma atómica. */
async function criarCheckout(userId, enderecoId) {
  return tx(async (c) => {
    const end = (await c.query(`SELECT * FROM clientes_enderecos WHERE id=$1 AND usuario_id=$2`, [enderecoId, userId])).rows[0];
    if (!end) throw new HttpError(404, 'Endereço de entrega não encontrado.');
    const itens = (await c.query(
      `SELECT ci.produto_id, ci.quantidade, p.nome, p.loja_id, p.preco, p.preco_promocional, p.publicacao, p.ativo,
              l.estado AS loja_estado, l.nome AS loja_nome,
              (SELECT url FROM produtos_imagens WHERE produto_id=p.id ORDER BY ordem,id LIMIT 1) AS imagem
         FROM carrinho_itens ci JOIN produtos p ON p.id=ci.produto_id JOIN lojas l ON l.id=p.loja_id
        WHERE ci.usuario_id=$1 ORDER BY ci.produto_id`, [userId])).rows;
    if (!itens.length) throw new HttpError(400, 'O carrinho está vazio.');

    const porLoja = new Map();
    for (const it of itens) {
      if (!it.ativo || it.publicacao !== 'publicado' || it.loja_estado !== 'aprovada') {
        throw new HttpError(409, `"${it.nome}" já não está disponível. Remova-o do carrinho.`);
      }
      if (!porLoja.has(it.loja_id)) porLoja.set(it.loja_id, { loja_id: it.loja_id, nome: it.loja_nome, itens: [] });
      porLoja.get(it.loja_id).itens.push(it);
    }
    let subtotal = 0, taxaTotal = 0;
    for (const g of porLoja.values()) {
      g.subtotal = g.itens.reduce((s, i) => s + precoEfectivo(i) * i.quantidade, 0);
      const t = await taxaEntrega(c, g.loja_id, end.provincia_id, end.municipio_id);
      if (!t) throw new HttpError(422, `A loja "${g.nome}" não entrega na zona seleccionada.`);
      g.taxa = t.taxa; g.prazo = t.prazo;
      subtotal += g.subtotal; taxaTotal += g.taxa;
    }
    const minutos = await reservaMinutos(c);
    const ck = (await c.query(
      `INSERT INTO checkouts(codigo,cliente_id,destinatario,telefone,provincia_id,municipio_id,comuna_id,bairro,referencia,
         subtotal,taxa_entrega,total,reserva_expira_em)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now() + ($13 || ' minutes')::interval) RETURNING *`,
      [codigoCheckout(), userId, end.destinatario, end.telefone, end.provincia_id, end.municipio_id, end.comuna_id,
        end.bairro, end.referencia, subtotal, taxaTotal, subtotal + taxaTotal, String(minutos)])).rows[0];

    const encPorLoja = new Map();
    for (const g of porLoja.values()) {
      const e = (await c.query(
        `INSERT INTO encomendas(codigo,checkout_id,loja_id,cliente_id,subtotal,taxa_entrega,prazo_dias,total)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [codigoEncomenda(), ck.id, g.loja_id, userId, g.subtotal, g.taxa, g.prazo, g.subtotal + g.taxa])).rows[0];
      encPorLoja.set(g.loja_id, e.id);
      await c.query(`INSERT INTO encomenda_eventos(encomenda_id,estado,nota) VALUES($1,'aguarda_pagamento','Encomenda criada')`, [e.id]);
    }
    for (const it of itens) { // ordenado por produto_id → evita deadlocks
      const encId = encPorLoja.get(it.loja_id);
      const unit = precoEfectivo(it);
      await c.query(
        `INSERT INTO encomenda_itens(encomenda_id,produto_id,nome,imagem_url,preco_unitario,quantidade,total) VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [encId, it.produto_id, it.nome, it.imagem, unit, it.quantidade, unit * it.quantidade]);
      const ok = await stock.reservar(c, it.produto_id, it.quantidade, encId);
      if (!ok) throw new HttpError(409, `Stock insuficiente para "${it.nome}".`);
    }
    await c.query(`DELETE FROM carrinho_itens WHERE usuario_id=$1`, [userId]);
    return { id: ck.id, minutos };
  }).then(({ id, minutos }) => {
    require('./workers').agendarExpiracao(minutos * 60 * 1000 + 1000); // liberta a reserva quando expirar
    return detalheCheckout(id, userId);
  });
}

async function detalheCheckout(id, userId) {
  const ck = (await query(
    `SELECT k.*, p.nome AS provincia, m.nome AS municipio, cm.nome AS comuna
       FROM checkouts k JOIN provincias p ON p.id=k.provincia_id JOIN municipios m ON m.id=k.municipio_id
       LEFT JOIN comunas cm ON cm.id=k.comuna_id
      WHERE k.id=$1 ${userId ? 'AND k.cliente_id=$2' : ''}`, userId ? [id, userId] : [id])).rows[0];
  if (!ck) throw new HttpError(404, 'Pedido não encontrado.');
  ck.encomendas = (await query(
    `SELECT e.*, l.nome AS loja_nome FROM encomendas e JOIN lojas l ON l.id=e.loja_id WHERE e.checkout_id=$1 ORDER BY e.id`, [id])).rows;
  for (const e of ck.encomendas) {
    e.itens = (await query(`SELECT * FROM encomenda_itens WHERE encomenda_id=$1 ORDER BY id`, [e.id])).rows;
  }
  ck.pagamento = (await query(`SELECT id,metodo,valor,estado,simulado,criado_em,pago_em FROM pagamentos WHERE checkout_id=$1 ORDER BY id DESC LIMIT 1`, [id])).rows[0] || null;
  return ck;
}

/** Liberta reservas e fecha o checkout (expirado | cancelado). Devolve false se já não estava a aguardar pagamento. */
async function libertarCheckout(c, checkoutId, novoEstado, motivo) {
  const ck = (await c.query(`SELECT * FROM checkouts WHERE id=$1 FOR UPDATE`, [checkoutId])).rows[0];
  if (!ck || ck.estado !== 'aguarda_pagamento') return false;
  const encs = (await c.query(`SELECT id FROM encomendas WHERE checkout_id=$1 AND estado='aguarda_pagamento'`, [checkoutId])).rows;
  for (const e of encs) {
    const itens = (await c.query(`SELECT produto_id, quantidade FROM encomenda_itens WHERE encomenda_id=$1 ORDER BY produto_id`, [e.id])).rows;
    for (const it of itens) await stock.libertar(c, it.produto_id, it.quantidade, e.id, motivo);
    await c.query(`UPDATE encomendas SET estado='cancelada', atualizado_em=now() WHERE id=$1`, [e.id]);
    await c.query(`INSERT INTO encomenda_eventos(encomenda_id,estado,nota) VALUES($1,'cancelada',$2)`, [e.id, motivo]);
  }
  await c.query(`UPDATE checkouts SET estado=$2 WHERE id=$1`, [checkoutId, novoEstado]);
  await c.query(`UPDATE pagamentos SET estado=$2 WHERE checkout_id=$1 AND estado='pendente'`, [checkoutId, novoEstado === 'expirado' ? 'expirado' : 'falhado']);
  await notify(c, ck.cliente_id, 'Pedido não concluído', `O pedido ${ck.codigo} foi ${novoEstado === 'expirado' ? 'cancelado por falta de pagamento' : 'cancelado'}.`, 'pedido', checkoutId);
  return true;
}

async function expirarReservas() {
  const r = await query(
    `SELECT k.id FROM checkouts k
      WHERE k.estado='aguarda_pagamento' AND k.reserva_expira_em < now()
        AND NOT EXISTS (SELECT 1 FROM pagamentos p WHERE p.checkout_id=k.id AND p.estado='pendente'
                         AND p.criado_em > now() - interval '30 minutes' AND NOT p.simulado)`);
  for (const row of r.rows) {
    await tx((c) => libertarCheckout(c, row.id, 'expirado', 'Reserva expirada sem pagamento'));
  }
  // Quando verificar de novo: na próxima expiração (mínimo 15 s para não insistir em pagamentos LIVE ainda pendentes).
  const prox = (await query(`SELECT EXTRACT(EPOCH FROM (MIN(reserva_expira_em) - now())) * 1000 AS ms FROM checkouts WHERE estado='aguarda_pagamento'`)).rows[0].ms;
  return { libertados: r.rows.length, proximaEmMs: prox == null ? null : Math.max(15000, Number(prox) + 1000) };
}

const TRANSICOES = {
  paga: ['em_preparacao', 'cancelada'],
  em_preparacao: ['enviada', 'cancelada'],
  enviada: ['entregue'],
  entregue: ['concluida'],
};

/** Mudança de estado pela loja (ou admin). */
async function mudarEstadoEncomenda({ encomendaId, lojaId, novoEstado, nota, rastreio, usuarioId, admin }) {
  return tx(async (c) => {
    const e = (await c.query(`SELECT * FROM encomendas WHERE id=$1 ${admin ? '' : 'AND loja_id=$2'} FOR UPDATE`,
      admin ? [encomendaId] : [encomendaId, lojaId])).rows[0];
    if (!e) throw new HttpError(404, 'Encomenda não encontrada.');
    if (!(TRANSICOES[e.estado] || []).includes(novoEstado)) {
      throw new HttpError(409, `Não é possível passar de "${e.estado}" para "${novoEstado}".`);
    }
    if (novoEstado === 'cancelada') {
      const itens = (await c.query(`SELECT produto_id, quantidade FROM encomenda_itens WHERE encomenda_id=$1 ORDER BY produto_id`, [e.id])).rows;
      for (const it of itens) {
        const r = await c.query(`UPDATE produtos SET stock = stock + $2, atualizado_em=now() WHERE id=$1 RETURNING stock, stock_reservado`, [it.produto_id, it.quantidade]);
        await c.query(
          `INSERT INTO stock_movimentos(produto_id,tipo,quantidade,motivo,encomenda_id,usuario_id,stock_depois) VALUES($1,'entrada',$2,'Encomenda cancelada',$3,$4,$5)`,
          [it.produto_id, it.quantidade, e.id, usuarioId, r.rows[0].stock - r.rows[0].stock_reservado]);
      }
      await c.query(`UPDATE comissoes SET estado='anulada' WHERE encomenda_id=$1`, [e.id]);
      await c.query(`UPDATE entregas SET estado='falhada' WHERE encomenda_id=$1`, [e.id]);
      const { notifyAdmins } = require('./audit');
      await notifyAdmins(c, 'Reembolso necessário', `A encomenda ${e.codigo} foi cancelada após pagamento (${e.total} Kz).`, 'reembolso', e.id);
    }
    await c.query(`UPDATE encomendas SET estado=$2, nota_loja=COALESCE($3,nota_loja), atualizado_em=now() WHERE id=$1`, [e.id, novoEstado, nota || null]);
    await c.query(`INSERT INTO encomenda_eventos(encomenda_id,estado,nota,usuario_id) VALUES($1,$2,$3,$4)`, [e.id, novoEstado, nota || null, usuarioId]);
    if (novoEstado === 'enviada') {
      await c.query(`UPDATE entregas SET estado='em_transito', codigo_rastreio=COALESCE($2,codigo_rastreio) WHERE encomenda_id=$1`, [e.id, rastreio || null]);
    }
    if (novoEstado === 'entregue') await c.query(`UPDATE entregas SET estado='entregue', entregue_em=now() WHERE encomenda_id=$1`, [e.id]);
    const textos = {
      em_preparacao: 'A loja está a preparar a sua encomenda.', enviada: 'A sua encomenda foi enviada.',
      entregue: 'A sua encomenda foi entregue.', concluida: 'Encomenda concluída. Obrigado pela compra!',
      cancelada: 'A loja cancelou a encomenda. Será contactado sobre o reembolso.',
    };
    await notify(c, e.cliente_id, `Encomenda ${e.codigo}`, textos[novoEstado], 'encomenda', e.id);
    return { id: e.id, estado: novoEstado };
  });
}

module.exports = { criarCheckout, detalheCheckout, libertarCheckout, expirarReservas, mudarEstadoEncomenda, precoEfectivo, TRANSICOES };
