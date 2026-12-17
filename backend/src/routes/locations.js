const router = require('express').Router();
const { query } = require('../db');
const { wrap } = require('../utils/http');

router.get('/provincias', wrap(async (_req, res) => {
  res.json((await query(`SELECT id, nome, capital FROM provincias ORDER BY nome`)).rows);
}));
router.get('/provincias/:id/municipios', wrap(async (req, res) => {
  res.json((await query(`SELECT id, nome FROM municipios WHERE provincia_id=$1 ORDER BY nome`, [req.params.id])).rows);
}));
router.get('/municipios/:id/comunas', wrap(async (req, res) => {
  res.json((await query(`SELECT id, nome FROM comunas WHERE municipio_id=$1 ORDER BY nome`, [req.params.id])).rows);
}));
module.exports = router;
