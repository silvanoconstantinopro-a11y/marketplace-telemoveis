# Referência da API (REST, JSON)

Base: `/api`. Autenticação: `Authorization: Bearer <access_token>`. Erros: `{ "erro": "mensagem", "campos": [...] }`.
Listagens paginadas aceitam `page` e `limit` e devolvem `{ itens, total, pagina, limite }`.

## Público
| Método | Rota | Descrição |
|---|---|---|
| GET | `/health` | Estado e modo de pagamento |
| GET | `/app/info` | Nome, versão, `demo`, disponibilidade do APK (`android`) e da app web (`web_app`) — usado pelo botão de download |
| GET | `/download/app.apk` (fora de `/api`) | Descarrega o APK (`backend/downloads/*.apk`) ou redirecciona para `APK_URL` |
| GET | `/uploads/<nome>` (fora de `/api`) | Imagens e documentos guardados na base de dados (cache de 7 dias) |
| GET | `/locations/provincias` · `/locations/provincias/:id/municipios` · `/locations/municipios/:id/comunas` | Localizações em cascata |
| GET | `/catalog/home` | Banners, destaques, ofertas, mais vendidos, recentes, marcas, sugestões |
| GET | `/catalog/products` | Filtros: `q, marca_id, categoria_id, loja_id, estado, min_preco, max_preco, ram, armazenamento, provincia_id, municipio_id, promocao=1, destaque=1, disponivel=1, ordenar=recentes\|preco_asc\|preco_desc\|promocao\|vendidos` |
| GET | `/catalog/products/:id` | Detalhe (inclui semelhantes) |
| GET | `/catalog/brands` · `/catalog/categories` · `/catalog/lojas/:id` | Apoio |

## Autenticação
`POST /auth/register` (cliente) · `POST /auth/register-loja` · `POST /auth/login` · `POST /auth/refresh` · `GET|PUT /auth/me` · `PUT /auth/password`
Uploads: `POST /uploads` (loja/admin, multipart `file`, imagens ou PDF até 8 MB) · `POST /uploads/public` (só imagens até 5 MB, limitado a 20/hora; usado no registo da loja). O tipo é validado pelo conteúdo do ficheiro e a resposta traz o `url` (`/uploads/<nome>`).

## Cliente (`papel=cliente`)
| Rota | Descrição |
|---|---|
| `GET|POST /me/enderecos`, `PUT|DELETE /me/enderecos/:id` | Moradas (valida província › município › comuna) |
| `GET /me/carrinho`, `PUT /me/carrinho/:produtoId {quantidade}`, `DELETE /me/carrinho` | Carrinho no servidor |
| `GET|PUT|DELETE /me/favoritos[/:produtoId]` | Favoritos |
| `GET /me/notificacoes`, `POST /me/notificacoes/ler` | Notificações |
| `GET /me/encomendas`, `GET /me/encomendas/:id`, `POST /me/encomendas/:id/confirmar-recebimento` | Acompanhamento |
| `GET|POST /me/reclamacoes` | Suporte |
| `POST /checkout {endereco_id}` | Cria pedido a partir do carrinho, calcula entrega por loja e **reserva o stock** |
| `POST /checkout/:id/pagar` | Botão Pagar (ver `PAGAMENTOS.md`) |
| `GET /checkout/:id/pagamento` | Estado do pagamento (polling) |
| `POST /checkout/:id/cancelar` | Cancela e liberta a reserva |
| `GET /checkout/:id` | Detalhe do pedido |

## Loja (`papel=loja`)
`GET|PUT /loja/perfil` · `GET|POST|PUT|DELETE /loja/zonas` · `GET /loja/dashboard` ·
`GET|POST /loja/produtos`, `GET|PUT|DELETE /loja/produtos/:id`, `PATCH /loja/produtos/:id/ativo` ·
`POST /loja/produtos/:id/stock {tipo: entrada|saida|ajuste, quantidade, motivo}` · `GET /loja/produtos/:id/movimentos` ·
`GET /loja/encomendas`, `GET /loja/encomendas/:id`, `PUT /loja/encomendas/:id/estado` ·
`GET /loja/relatorios/vendas?de&ate` · `GET /loja/comissoes` · `GET /loja/notificacoes`.

## Administrador (`papel=admin`)
`/admin/dashboard` · `/admin/lojas` (+ `PUT :id/estado`, `PUT :id/comercial`) · `/admin/clientes` · `PUT /admin/usuarios/:id/ativo` ·
`/admin/produtos` (+ `PUT :id/publicacao`, `PUT :id/destaque`) · CRUD `/admin/marcas|categorias|planos|banners` ·
`/admin/encomendas` · `/admin/pagamentos` · `/admin/comissoes` (+ `POST liquidar`) · `/admin/reclamacoes` ·
`/admin/relatorios/financeiro` · `/admin/configuracoes` · `/admin/localizacoes/*` · `/admin/auditoria`.

## Estados
- **Encomenda:** `aguarda_pagamento → paga → em_preparacao → enviada → entregue → concluida`; `cancelada` a partir de `paga`/`em_preparacao`.
- **Pagamento:** `pendente → pago | falhado | expirado` (`reembolsado` reservado).
- **Produto:** `pendente → publicado | rejeitado`. **Loja:** `pendente → aprovada | rejeitada | suspensa`.
