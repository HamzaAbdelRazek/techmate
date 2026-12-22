const express = require('express');
const { db } = require('../db/database');
const { hashPassword, verifyPassword, signToken } = require('../services/authService');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * POST /api/auth/login
 * Autenticazione reale con user/email, password e verifica opzionale del ruolo selezionato.
 */
router.post('/login', (req, res) => {
  const { email, username, password, ruolo } = req.body || {};
  const cleanId = String(email || username || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanId || !cleanPassword) {
    return res.status(400).json({ error: 'Inserisci user/email e password.' });
  }

  const user = db
    .prepare(
      `
      SELECT id, nome, email, password_hash, ruolo, organization_id
      FROM users
      WHERE LOWER(email) = ?
         OR LOWER(nome) = ?
         OR LOWER(SUBSTR(email, 1, INSTR(email, '@') - 1)) = ?
    `
    )
    .get(cleanId, cleanId, cleanId);

  if (!user || !verifyPassword(cleanPassword, user.password_hash)) {
    return res.status(401).json({ error: 'Credenziali non valide. Controlla user e password.' });
  }

  if (ruolo && user.ruolo !== ruolo) {
    return res.status(403).json({
      error: `Il ruolo selezionato ("${ruolo}") non corrisponde a questo account.`,
    });
  }

  const safeUser = {
    id: user.id,
    nome: user.nome,
    email: user.email,
    ruolo: user.ruolo,
    organization_id: user.organization_id,
  };

  const token = signToken(safeUser);
  res.json({
    token,
    user: safeUser,
    organization:
      safeUser.organization_id === 'org_fvg_demo'
        ? { id: 'org_fvg_demo', nome: 'Officina & Impianti FVG Demo' }
        : null,
  });
});

/**
 * POST /api/auth/register
 * Registrazione rapida di un nuovo utente domestico (non consente mai auto-assegnazione admin/esperto).
 */
router.post('/register', (req, res) => {
  const { nome, email, password } = req.body || {};
  const cleanNome = String(nome || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanNome || !cleanEmail || cleanPassword.length < 4) {
    return res.status(400).json({
      error: 'Inserisci nome, email valida e una password di almeno 4 caratteri.',
    });
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
    .get(cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Esiste già un account registrato con questa email.' });
  }

  const passwordHash = hashPassword(cleanPassword);
  const result = db
    .prepare(
      `INSERT INTO users (nome, email, password_hash, ruolo, organization_id)
       VALUES (?, ?, ?, 'domestico', NULL)`
    )
    .run(cleanNome, cleanEmail, passwordHash);

  const safeUser = {
    id: Number(result.lastInsertRowid),
    nome: cleanNome,
    email: cleanEmail,
    ruolo: 'domestico',
    organization_id: null,
  };

  const token = signToken(safeUser);
  res.status(201).json({
    token,
    user: safeUser,
  });
});

/**
 * GET /api/auth/me
 * Restituisce i dati dell'utente autenticato tramite Bearer token.
 */
router.get('/me', requireAuth, (req, res) => {
  res.json({
    user: req.user,
    organization:
      req.user.organization_id === 'org_fvg_demo'
        ? { id: 'org_fvg_demo', nome: 'Officina & Impianti FVG Demo' }
        : null,
  });
});

module.exports = router;
