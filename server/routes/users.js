const express = require('express');
const { db } = require('../db/database');
const { hashPassword } = require('../services/authService');
const { requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

const VALID_ROLES = ['domestico', 'operatore', 'esperto', 'admin'];

/**
 * GET /api/users — RISERVATO AD ADMIN
 * Restituisce tutti gli utenti della piattaforma con conteggio dispositivi e interventi.
 */
router.get('/', requireRole('admin'), (_req, res) => {
  const users = db
    .prepare(
      `
      SELECT
        u.id, u.nome, u.email, u.ruolo, u.organization_id,
        (SELECT COUNT(*) FROM user_devices ud WHERE ud.user_id = u.id) AS devices_count,
        (SELECT COUNT(*) FROM diagnostics_log l WHERE l.user_id = u.id) AS logs_count
      FROM users u
      ORDER BY CASE u.ruolo WHEN 'admin' THEN 1 WHEN 'esperto' THEN 2 WHEN 'operatore' THEN 3 ELSE 4 END, u.id ASC
    `
    )
    .all();

  res.json({
    users,
    organization: {
      id: 'org_fvg_demo',
      nome: 'Officina & Impianti FVG Demo',
    },
  });
});

/**
 * POST /api/users — RISERVATO AD ADMIN
 * Crea un nuovo utente di qualsiasi ruolo (domestico, operatore, esperto, admin).
 */
router.post('/', requireRole('admin'), (req, res) => {
  const { nome, email, password, ruolo = 'domestico', organization_id } = req.body || {};
  const cleanNome = String(nome || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanNome || !cleanEmail || cleanPassword.length < 4) {
    return res.status(400).json({
      error: 'Inserisci nome, email valida e password di almeno 4 caratteri.',
    });
  }

  if (!VALID_ROLES.includes(ruolo)) {
    return res.status(400).json({
      error: `Ruolo non valido. Valori ammessi: ${VALID_ROLES.join(', ')}.`,
    });
  }

  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Esiste già un utente con questa email.' });
  }

  const cleanOrg =
    ruolo === 'operatore' || ruolo === 'esperto'
      ? String(organization_id || 'org_fvg_demo').trim()
      : null;

  const result = db
    .prepare(
      `
      INSERT INTO users (nome, email, password_hash, ruolo, organization_id)
      VALUES (?, ?, ?, ?, ?)
    `
    )
    .run(cleanNome, cleanEmail, hashPassword(cleanPassword), ruolo, cleanOrg);

  const created = db
    .prepare('SELECT id, nome, email, ruolo, organization_id FROM users WHERE id = ?')
    .get(result.lastInsertRowid);

  res.status(201).json({
    user: { ...created, devices_count: 0, logs_count: 0 },
    message: `Utente "${created.nome}" (${created.ruolo}) creato con successo.`,
  });
});

/**
 * PATCH /api/users/:id — RISERVATO AD ADMIN
 * Permette all'Admin di aggiornare nome, email, ruolo, organizzazione o reimpostare la password.
 */
router.patch('/:id', requireRole('admin'), (req, res) => {
  const userId = Number(req.params.id);
  const existing = db
    .prepare('SELECT id, nome, email, ruolo, organization_id FROM users WHERE id = ?')
    .get(userId);
  if (!existing) {
    return res.status(404).json({ error: 'Utente non trovato.' });
  }

  const cleanNome = String(req.body.nome ?? existing.nome).trim();
  const cleanEmail = String(req.body.email ?? existing.email).trim().toLowerCase();
  const nextRole = req.body.ruolo ?? existing.ruolo;
  const newPassword = String(req.body.password || '');

  if (!cleanNome || !cleanEmail) {
    return res.status(400).json({ error: 'Nome ed email sono obbligatori.' });
  }
  if (!VALID_ROLES.includes(nextRole)) {
    return res.status(400).json({ error: 'Ruolo non valido.' });
  }

  // Impedisce di rimuovere l'ultimo Admin della piattaforma
  if (existing.ruolo === 'admin' && nextRole !== 'admin') {
    const adminCount = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE ruolo = 'admin'")
      .get().count;
    if (adminCount <= 1) {
      return res.status(400).json({
        error: "Impossibile declassare l'ultimo Amministratore attivo della piattaforma.",
      });
    }
  }

  const emailTaken = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
    .get(cleanEmail, userId);
  if (emailTaken) {
    return res.status(409).json({ error: 'Email già utilizzata da un altro utente.' });
  }

  const cleanOrg =
    nextRole === 'operatore' || nextRole === 'esperto'
      ? String(req.body.organization_id ?? existing.organization_id ?? 'org_fvg_demo').trim()
      : null;

  if (newPassword) {
    if (newPassword.length < 4) {
      return res.status(400).json({ error: 'La nuova password deve avere almeno 4 caratteri.' });
    }
    db.prepare(
      'UPDATE users SET nome = ?, email = ?, ruolo = ?, organization_id = ?, password_hash = ? WHERE id = ?'
    ).run(cleanNome, cleanEmail, nextRole, cleanOrg, hashPassword(newPassword), userId);
  } else {
    db.prepare(
      'UPDATE users SET nome = ?, email = ?, ruolo = ?, organization_id = ? WHERE id = ?'
    ).run(cleanNome, cleanEmail, nextRole, cleanOrg, userId);
  }

  const updated = db
    .prepare('SELECT id, nome, email, ruolo, organization_id FROM users WHERE id = ?')
    .get(userId);

  res.json({ user: updated });
});

/**
 * DELETE /api/users/:id — RISERVATO AD ADMIN
 * Cancella un utente (con protezione anti-auto-eliminazione e anti-rimozione ultimo Admin).
 */
router.delete('/:id', requireRole('admin'), (req, res) => {
  const userId = Number(req.params.id);
  const existing = db
    .prepare('SELECT id, nome, ruolo FROM users WHERE id = ?')
    .get(userId);
  if (!existing) {
    return res.status(404).json({ error: 'Utente non trovato.' });
  }

  if (req.user.id === userId) {
    return res.status(400).json({
      error: 'Non puoi eliminare il tuo stesso account Admin mentre sei connesso.',
    });
  }

  if (existing.ruolo === 'admin') {
    const adminCount = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE ruolo = 'admin'")
      .get().count;
    if (adminCount <= 1) {
      return res.status(400).json({
        error: "Impossibile eliminare l'ultimo Amministratore della piattaforma.",
      });
    }
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  res.json({ ok: true, deleted_id: userId, deleted_nome: existing.nome });
});

module.exports = router;
