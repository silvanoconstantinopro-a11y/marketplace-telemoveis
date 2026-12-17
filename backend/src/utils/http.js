const { ZodError } = require('zod');
const config = require('../config');

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Valida req[source] com um esquema zod e substitui pelo valor já convertido. */
const validate = (schema, source = 'body') => (req, _res, next) => {
  const r = schema.safeParse(req[source]);
  if (!r.success) return next(r.error);
  req[source] = r.data;
  next();
};

const absUrl = (u) => {
  if (!u) return null;

  const valor = String(u);

  // Caminhos relativos: acrescenta o endereço público da aplicação.
  if (!/^https?:\/\//i.test(valor)) {
    return `${config.publicUrl}${valor.startsWith('/') ? '' : '/'}${valor}`;
  }

  try {
    const url = new URL(valor);

    const enderecoLocal = ['localhost', '127.0.0.1', '0.0.0.0']
      .includes(url.hostname);

    if (enderecoLocal) {
      const base = new URL(config.publicUrl);

      const baseLocal = ['localhost', '127.0.0.1', '0.0.0.0']
        .includes(base.hostname);

      // Só converte quando a aplicação está num endereço público.
      if (!baseLocal) {
        return `${config.publicUrl}${url.pathname}${url.search}${url.hash}`;
      }
    }

    return valor;
  } catch {
    return valor;
  }
};

const pageParams = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
};

function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      erro: 'Dados inválidos.',
      campos: err.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
    });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ erro: err.message, detalhes: err.details });
  if (err.code === '23505') return res.status(409).json({ erro: 'Já existe um registo com estes dados.' });
  if (err.code === '23503') return res.status(409).json({ erro: 'Registo relacionado inexistente ou em uso.' });
  if (err.code === '23514') return res.status(409).json({ erro: 'Operação viola uma regra de dados (ex.: stock insuficiente).' });
  if (err.name === 'MulterError') return res.status(400).json({ erro: `Upload inválido: ${err.message}` });
  console.error(err);
  res.status(500).json({ erro: 'Erro interno do servidor.' });
}

module.exports = { HttpError, wrap, validate, absUrl, pageParams, errorHandler };
