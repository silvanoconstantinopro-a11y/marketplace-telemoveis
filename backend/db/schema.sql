-- Marketplace de Telemóveis – esquema PostgreSQL
-- Todas as quantias monetárias em Kz (kwanza), NUMERIC(14,2).

CREATE TABLE IF NOT EXISTS provincias (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  capital TEXT
);
CREATE TABLE IF NOT EXISTS municipios (
  id SERIAL PRIMARY KEY,
  provincia_id INT NOT NULL REFERENCES provincias(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  UNIQUE (provincia_id, nome)
);
CREATE TABLE IF NOT EXISTS comunas (
  id SERIAL PRIMARY KEY,
  municipio_id INT NOT NULL REFERENCES municipios(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  UNIQUE (municipio_id, nome)
);

CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  telefone TEXT,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('cliente','loja','admin')),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS planos (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  mensalidade NUMERIC(14,2) NOT NULL DEFAULT 0,
  comissao_pct NUMERIC(5,2) NOT NULL DEFAULT 5,
  max_produtos INT,
  descricao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS lojas (
  id SERIAL PRIMARY KEY,
  usuario_id INT NOT NULL UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  responsavel TEXT NOT NULL,
  nif TEXT,
  telefone TEXT NOT NULL,
  email TEXT NOT NULL,
  provincia_id INT NOT NULL REFERENCES provincias(id),
  municipio_id INT NOT NULL REFERENCES municipios(id),
  comuna_id INT REFERENCES comunas(id),
  endereco TEXT NOT NULL,
  logo_url TEXT,
  foto_url TEXT,
  descricao TEXT,
  documentos JSONB NOT NULL DEFAULT '[]',
  estado TEXT NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente','aprovada','rejeitada','suspensa')),
  motivo_estado TEXT,
  plano_id INT REFERENCES planos(id),
  comissao_pct NUMERIC(5,2),          -- sobrepõe a do plano, se definida
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS zonas_entrega (
  id SERIAL PRIMARY KEY,
  loja_id INT NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  provincia_id INT NOT NULL REFERENCES provincias(id),
  municipio_id INT REFERENCES municipios(id),   -- NULL = toda a província
  taxa NUMERIC(14,2) NOT NULL DEFAULT 0,
  prazo_dias INT NOT NULL DEFAULT 2
);
CREATE INDEX IF NOT EXISTS idx_zonas_loja ON zonas_entrega(loja_id);

CREATE TABLE IF NOT EXISTS marcas (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  popular BOOLEAN NOT NULL DEFAULT FALSE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS produtos (
  id SERIAL PRIMARY KEY,
  loja_id INT NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  marca_id INT NOT NULL REFERENCES marcas(id),
  categoria_id INT REFERENCES categorias(id),
  modelo TEXT NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  preco NUMERIC(14,2) NOT NULL CHECK (preco >= 0),
  preco_promocional NUMERIC(14,2) CHECK (preco_promocional IS NULL OR preco_promocional >= 0),
  stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  stock_reservado INT NOT NULL DEFAULT 0 CHECK (stock_reservado >= 0),
  stock_minimo INT NOT NULL DEFAULT 3,
  cor TEXT,
  ram_gb INT,
  armazenamento_gb INT,
  estado_equipamento TEXT NOT NULL DEFAULT 'novo' CHECK (estado_equipamento IN ('novo','usado','recondicionado')),
  garantia_meses INT NOT NULL DEFAULT 0,
  codigo_interno TEXT,
  video_url TEXT,
  especificacoes JSONB NOT NULL DEFAULT '{}',
  destaque BOOLEAN NOT NULL DEFAULT FALSE,
  publicacao TEXT NOT NULL DEFAULT 'pendente' CHECK (publicacao IN ('pendente','publicado','rejeitado')),
  motivo_rejeicao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (stock_reservado <= stock),
  UNIQUE (loja_id, codigo_interno)
);
CREATE INDEX IF NOT EXISTS idx_produtos_loja ON produtos(loja_id);
CREATE INDEX IF NOT EXISTS idx_produtos_marca ON produtos(marca_id);
CREATE INDEX IF NOT EXISTS idx_produtos_pub ON produtos(publicacao, ativo);

CREATE TABLE IF NOT EXISTS produtos_imagens (
  id SERIAL PRIMARY KEY,
  produto_id INT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  ordem INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_imagens_produto ON produtos_imagens(produto_id, ordem);

CREATE TABLE IF NOT EXISTS clientes_enderecos (
  id SERIAL PRIMARY KEY,
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  rotulo TEXT NOT NULL DEFAULT 'Casa',
  destinatario TEXT NOT NULL,
  telefone TEXT NOT NULL,
  provincia_id INT NOT NULL REFERENCES provincias(id),
  municipio_id INT NOT NULL REFERENCES municipios(id),
  comuna_id INT REFERENCES comunas(id),
  bairro TEXT,
  referencia TEXT,
  principal BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS carrinho_itens (
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  produto_id INT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  quantidade INT NOT NULL CHECK (quantidade > 0),
  PRIMARY KEY (usuario_id, produto_id)
);

CREATE TABLE IF NOT EXISTS favoritos (
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  produto_id INT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  PRIMARY KEY (usuario_id, produto_id)
);

-- Um checkout = um pagamento; pode gerar várias encomendas (uma por loja)
CREATE TABLE IF NOT EXISTS checkouts (
  id SERIAL PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  cliente_id INT NOT NULL REFERENCES usuarios(id),
  destinatario TEXT NOT NULL,
  telefone TEXT NOT NULL,
  provincia_id INT NOT NULL REFERENCES provincias(id),
  municipio_id INT NOT NULL REFERENCES municipios(id),
  comuna_id INT REFERENCES comunas(id),
  bairro TEXT,
  referencia TEXT,
  subtotal NUMERIC(14,2) NOT NULL,
  taxa_entrega NUMERIC(14,2) NOT NULL DEFAULT 0,
  total NUMERIC(14,2) NOT NULL,
  estado TEXT NOT NULL DEFAULT 'aguarda_pagamento' CHECK (estado IN ('aguarda_pagamento','pago','expirado','cancelado')),
  reserva_expira_em TIMESTAMPTZ NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS encomendas (
  id SERIAL PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  checkout_id INT NOT NULL REFERENCES checkouts(id) ON DELETE CASCADE,
  loja_id INT NOT NULL REFERENCES lojas(id),
  cliente_id INT NOT NULL REFERENCES usuarios(id),
  subtotal NUMERIC(14,2) NOT NULL,
  taxa_entrega NUMERIC(14,2) NOT NULL DEFAULT 0,
  prazo_dias INT,
  total NUMERIC(14,2) NOT NULL,
  estado TEXT NOT NULL DEFAULT 'aguarda_pagamento' CHECK (estado IN
    ('aguarda_pagamento','paga','em_preparacao','enviada','entregue','concluida','cancelada','pagamento_falhado')),
  nota_loja TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_enc_loja ON encomendas(loja_id, estado);
CREATE INDEX IF NOT EXISTS idx_enc_cliente ON encomendas(cliente_id);

CREATE TABLE IF NOT EXISTS encomenda_itens (
  id SERIAL PRIMARY KEY,
  encomenda_id INT NOT NULL REFERENCES encomendas(id) ON DELETE CASCADE,
  produto_id INT NOT NULL REFERENCES produtos(id),
  nome TEXT NOT NULL,
  imagem_url TEXT,
  preco_unitario NUMERIC(14,2) NOT NULL,
  quantidade INT NOT NULL CHECK (quantidade > 0),
  total NUMERIC(14,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS encomenda_eventos (
  id SERIAL PRIMARY KEY,
  encomenda_id INT NOT NULL REFERENCES encomendas(id) ON DELETE CASCADE,
  estado TEXT NOT NULL,
  nota TEXT,
  usuario_id INT REFERENCES usuarios(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS entregas (
  id SERIAL PRIMARY KEY,
  encomenda_id INT NOT NULL UNIQUE REFERENCES encomendas(id) ON DELETE CASCADE,
  responsavel TEXT NOT NULL DEFAULT 'loja' CHECK (responsavel IN ('loja','plataforma')),
  estado TEXT NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente','em_transito','entregue','falhada')),
  codigo_rastreio TEXT,
  previsao DATE,
  entregue_em TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS pagamentos (
  id SERIAL PRIMARY KEY,
  checkout_id INT NOT NULL REFERENCES checkouts(id) ON DELETE CASCADE,
  metodo TEXT NOT NULL DEFAULT 'multicaixa_express',
  valor NUMERIC(14,2) NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente','pago','falhado','expirado','reembolsado')),
  simulado BOOLEAN NOT NULL DEFAULT FALSE,
  referencia_externa TEXT,
  chave_idempotencia TEXT UNIQUE,
  processar_em TIMESTAMPTZ,            -- usado pelo modo simulado (agora + 5 s)
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  pago_em TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_pag_checkout ON pagamentos(checkout_id);
CREATE INDEX IF NOT EXISTS idx_pag_pendente ON pagamentos(estado, processar_em);

CREATE TABLE IF NOT EXISTS stock_movimentos (
  id SERIAL PRIMARY KEY,
  produto_id INT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('entrada','saida','reserva','libertacao','ajuste')),
  quantidade INT NOT NULL,
  motivo TEXT,
  encomenda_id INT REFERENCES encomendas(id) ON DELETE SET NULL,
  usuario_id INT REFERENCES usuarios(id),
  stock_depois INT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mov_produto ON stock_movimentos(produto_id, criado_em DESC);

CREATE TABLE IF NOT EXISTS comissoes (
  id SERIAL PRIMARY KEY,
  encomenda_id INT NOT NULL UNIQUE REFERENCES encomendas(id) ON DELETE CASCADE,
  loja_id INT NOT NULL REFERENCES lojas(id),
  valor_venda NUMERIC(14,2) NOT NULL,
  percentagem NUMERIC(5,2) NOT NULL,
  valor_comissao NUMERIC(14,2) NOT NULL,
  valor_liquido NUMERIC(14,2) NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente','liquidada','anulada')),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notificacoes (
  id SERIAL PRIMARY KEY,
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  mensagem TEXT,
  tipo TEXT,
  referencia_id INT,
  lida BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notificacoes(usuario_id, lida, criado_em DESC);

CREATE TABLE IF NOT EXISTS reclamacoes (
  id SERIAL PRIMARY KEY,
  cliente_id INT NOT NULL REFERENCES usuarios(id),
  encomenda_id INT REFERENCES encomendas(id),
  assunto TEXT NOT NULL,
  mensagem TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'aberta' CHECK (estado IN ('aberta','em_analise','resolvida','rejeitada')),
  resposta TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  respondido_em TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS banners (
  id SERIAL PRIMARY KEY,
  titulo TEXT NOT NULL,
  subtitulo TEXT,
  imagem_url TEXT,
  produto_id INT REFERENCES produtos(id) ON DELETE SET NULL,
  ordem INT NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS configuracoes (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  descricao TEXT
);

CREATE TABLE IF NOT EXISTS auditoria (
  id BIGSERIAL PRIMARY KEY,
  usuario_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
  acao TEXT NOT NULL,
  entidade TEXT,
  entidade_id TEXT,
  detalhes JSONB,
  ip TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_aud_data ON auditoria(criado_em DESC);

-- Ficheiros enviados (fotografias, logótipos, documentos) guardados na própria base de dados:
-- funcionam em qualquer hospedagem (discos efémeros) e entram nas cópias de segurança do Neon.
CREATE TABLE IF NOT EXISTS ficheiros (
  nome TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  tamanho INT NOT NULL,
  dados BYTEA NOT NULL,
  usuario_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
