const express = require('express');
const { db } = require('../db/database');
const { requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * GET /api/users — RISERVATO AD ADMIN
 * Restituisce l'elenco utenti registrati (senza password_hash) per finalità amministrative.
 */
router.get('/', requireRole('admin'), (_req, res) => {
  const users = db
    .prepare('SELECT id, nome, email, ruolo, organization_id FROM users ORDER BY id ASC')
    .all();

  res.json({
    users,
    organization: {
      id: 'org_fvg_demo',
      nome: 'Officina & Impianti FVG Demo',
    },
  });
});

module.exports = router;
