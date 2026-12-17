const { absUrl } = require('./http');

const IMG = `(SELECT COALESCE(json_agg(i.url ORDER BY i.ordem, i.id), '[]'::json) FROM produtos_imagens i WHERE i.produto_id=p.id) AS imagens`;

const PRODUTO_BASE = `
  SELECT p.id, p.loja_id, p.marca_id, p.categoria_id, p.modelo, p.nome, p.descricao, p.preco, p.preco_promocional,
         CASE WHEN p.preco_promocional IS NOT NULL AND p.preco_promocional < p.preco THEN p.preco_promocional ELSE p.preco END AS preco_final,
         (p.stock - p.stock_reservado) AS disponivel, p.cor, p.ram_gb, p.armazenamento_gb, p.estado_equipamento,
         p.garantia_meses, p.especificacoes, p.video_url, p.destaque, p.criado_em,
         m.nome AS marca, c.nome AS categoria, l.nome AS loja_nome, l.logo_url AS loja_logo,
         pr.nome AS loja_provincia, mu.nome AS loja_municipio, ${IMG}
    FROM produtos p
    JOIN marcas m ON m.id = p.marca_id
    LEFT JOIN categorias c ON c.id = p.categoria_id
    JOIN lojas l ON l.id = p.loja_id
    JOIN provincias pr ON pr.id = l.provincia_id
    JOIN municipios mu ON mu.id = l.municipio_id`;

const VISIVEL = `p.ativo AND p.publicacao='publicado' AND l.estado='aprovada'`;

function serializarProduto(p) {
  const imagens = (p.imagens || []).map(absUrl);
  return {
    ...p,
    imagens,
    imagem: imagens[0] || null,
    loja_logo: absUrl(p.loja_logo),
    em_promocao: p.preco_promocional != null && p.preco_promocional < p.preco,
    em_stock: p.disponivel > 0,
  };
}
module.exports = { PRODUTO_BASE, VISIVEL, IMG, serializarProduto };
