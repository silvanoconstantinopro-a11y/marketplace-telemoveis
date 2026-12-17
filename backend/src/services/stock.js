const { HttpError } = require('../utils/http');

/** Reserva atómica: só reserva se houver disponível (stock - reservado >= qtd). */
async function reservar(c, produtoId, qtd, encomendaId) {
  const r = await c.query(
    `UPDATE produtos SET stock_reservado = stock_reservado + $2, atualizado_em=now()
      WHERE id=$1 AND ativo AND publicacao='publicado' AND stock - stock_reservado >= $2
      RETURNING stock, stock_reservado`, [produtoId, qtd]);
  if (!r.rows[0]) return false;
  await c.query(
    `INSERT INTO stock_movimentos(produto_id,tipo,quantidade,motivo,encomenda_id,stock_depois)
     VALUES($1,'reserva',$2,'Reserva de encomenda',$3,$4)`,
    [produtoId, qtd, encomendaId || null, r.rows[0].stock - r.rows[0].stock_reservado]);
  return true;
}

async function libertar(c, produtoId, qtd, encomendaId, motivo) {
  const r = await c.query(
    `UPDATE produtos SET stock_reservado = GREATEST(stock_reservado - $2, 0), atualizado_em=now()
      WHERE id=$1 RETURNING stock, stock_reservado`, [produtoId, qtd]);
  await c.query(
    `INSERT INTO stock_movimentos(produto_id,tipo,quantidade,motivo,encomenda_id,stock_depois)
     VALUES($1,'libertacao',$2,$3,$4,$5)`,
    [produtoId, qtd, motivo || 'Reserva libertada', encomendaId || null, r.rows[0].stock - r.rows[0].stock_reservado]);
}

/** Converte reserva em saída definitiva (pagamento confirmado). */
async function confirmarSaida(c, produtoId, qtd, encomendaId) {
  const r = await c.query(
    `UPDATE produtos SET stock = stock - $2, stock_reservado = GREATEST(stock_reservado - $2, 0), atualizado_em=now()
      WHERE id=$1 RETURNING stock, stock_reservado, stock_minimo, nome, loja_id`, [produtoId, qtd]);
  const p = r.rows[0];
  await c.query(
    `INSERT INTO stock_movimentos(produto_id,tipo,quantidade,motivo,encomenda_id,stock_depois)
     VALUES($1,'saida',$2,'Venda confirmada',$3,$4)`, [produtoId, qtd, encomendaId, p.stock - p.stock_reservado]);
  return p;
}

/** Movimentos manuais da loja: entrada | saida | ajuste (define quantidade absoluta). */
async function movimentoManual(c, produtoId, tipo, quantidade, motivo, usuarioId) {
  const cur = (await c.query(`SELECT stock, stock_reservado FROM produtos WHERE id=$1 FOR UPDATE`, [produtoId])).rows[0];
  if (!cur) throw new HttpError(404, 'Produto não encontrado.');
  let novo;
  if (tipo === 'entrada') novo = cur.stock + quantidade;
  else if (tipo === 'saida') novo = cur.stock - quantidade;
  else novo = quantidade;
  if (novo < cur.stock_reservado) {
    throw new HttpError(409, `Stock não pode ficar abaixo das unidades reservadas (${cur.stock_reservado}).`);
  }
  if (novo < 0) throw new HttpError(409, 'Stock não pode ser negativo.');
  await c.query(`UPDATE produtos SET stock=$2, atualizado_em=now() WHERE id=$1`, [produtoId, novo]);
  await c.query(
    `INSERT INTO stock_movimentos(produto_id,tipo,quantidade,motivo,usuario_id,stock_depois) VALUES($1,$2,$3,$4,$5,$6)`,
    [produtoId, tipo, tipo === 'ajuste' ? novo - cur.stock : quantidade, motivo || null, usuarioId, novo - cur.stock_reservado]);
  return { stock: novo, stock_reservado: cur.stock_reservado, disponivel: novo - cur.stock_reservado };
}

module.exports = { reservar, libertar, confirmarSaida, movimentoManual };
