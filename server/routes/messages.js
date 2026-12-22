const express = require('express');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * Restituisce i destinatari a cui l'utente corrente può inviare una mail interna:
 * - Admin: chiunque (tutti gli utenti)
 * - Operatore / Esperto: colleghi della stessa organization_id + Admin
 * - Domestico: altri utenti domestici + Admin
 */
function getAllowedRecipients(currentUser) {
  if (currentUser.ruolo === 'admin') {
    return db
      .prepare(
        'SELECT id, nome, email, ruolo, organization_id FROM users WHERE id != ? ORDER BY ruolo ASC, nome ASC'
      )
      .all(currentUser.id);
  }

  if (currentUser.ruolo === 'operatore' || currentUser.ruolo === 'esperto') {
    return db
      .prepare(
        `
        SELECT id, nome, email, ruolo, organization_id
        FROM users
        WHERE id != ? AND (ruolo = 'admin' OR organization_id = ?)
        ORDER BY CASE ruolo WHEN 'admin' THEN 1 WHEN 'esperto' THEN 2 ELSE 3 END, nome ASC
      `
      )
      .all(currentUser.id, currentUser.organization_id || 'org_fvg_demo');
  }

  return db
    .prepare(
      `
      SELECT id, nome, email, ruolo, organization_id
      FROM users
      WHERE id != ? AND ruolo IN ('admin', 'domestico')
      ORDER BY CASE ruolo WHEN 'admin' THEN 1 ELSE 2 END, nome ASC
    `
    )
    .all(currentUser.id);
}

/**
 * GET /api/messages/recipients
 * Rubrica destinatari autorizzati per la composizione di una mail interna.
 */
router.get('/recipients', requireAuth, (req, res) => {
  const recipients = getAllowedRecipients(req.user);
  res.json({ recipients });
});

/**
 * GET /api/messages/unread-count
 * Contatore messaggi non letti per il badge nella barra di navigazione.
 */
router.get('/unread-count', requireAuth, (req, res) => {
  const count = db
    .prepare('SELECT COUNT(*) AS count FROM internal_messages WHERE recipient_id = ? AND letto = 0')
    .get(req.user.id).count;
  res.json({ unread_count: Number(count) || 0 });
});

/**
 * GET /api/messages?box=inbox|sent|all
 * - inbox: messaggi ricevuti dall'utente autenticato
 * - sent: messaggi inviati dall'utente autenticato
 * - all (solo Admin): panoramica completa di tutte le comunicazioni interne
 */
router.get('/', requireAuth, (req, res) => {
  const box = req.query.box || 'inbox';

  if (box === 'all' && req.user.ruolo !== 'admin') {
    return res.status(403).json({
      error: 'Solo un Amministratore può consultare tutte le comunicazioni del sistema.',
    });
  }

  let where = 'm.recipient_id = ?';
  const params = [req.user.id];

  if (box === 'sent') {
    where = 'm.sender_id = ?';
  } else if (box === 'all') {
    where = '1 = 1';
    params.length = 0;
  }

  const messages = db
    .prepare(
      `
      SELECT
        m.*,
        s.nome AS sender_nome, s.email AS sender_email, s.ruolo AS sender_ruolo,
        r.nome AS recipient_nome, r.email AS recipient_email, r.ruolo AS recipient_ruolo,
        d.nome AS device_nome
      FROM internal_messages m
      JOIN users s ON s.id = m.sender_id
      JOIN users r ON r.id = m.recipient_id
      LEFT JOIN devices d ON d.id = m.device_id
      WHERE ${where}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 100
    `
    )
    .all(...params)
    .map((row) => ({ ...row, letto: Boolean(row.letto) }));

  const unreadCount = db
    .prepare('SELECT COUNT(*) AS count FROM internal_messages WHERE recipient_id = ? AND letto = 0')
    .get(req.user.id).count;

  res.json({ messages, unread_count: Number(unreadCount) || 0 });
});

/**
 * POST /api/messages
 * Invia una mail interna a un destinatario (oppure Broadcast a tutti / per ruolo se Admin!).
 */
router.post('/', requireAuth, (req, res) => {
  const { recipient_id, broadcast_role, oggetto, corpo, device_id } = req.body || {};
  const cleanSubject = String(oggetto || '').trim();
  const cleanBody = String(corpo || '').trim();
  const parsedDeviceId = device_id ? Number(device_id) : null;

  if (!cleanSubject || !cleanBody) {
    return res.status(400).json({ error: 'Inserisci sia l\'oggetto sia il testo del messaggio.' });
  }

  if (parsedDeviceId) {
    const devExists = db.prepare('SELECT id FROM devices WHERE id = ?').get(parsedDeviceId);
    if (!devExists) {
      return res.status(404).json({ error: 'Dispositivo collegato non trovato.' });
    }
  }

  // Modalità Broadcast riservata ad Admin (invia a tutti o a uno specifico ruolo)
  if (broadcast_role) {
    if (req.user.ruolo !== 'admin') {
      return res.status(403).json({
        error: 'Solo un Amministratore può inviare messaggi broadcast a più utenti.',
      });
    }

    const targets =
      broadcast_role === 'all'
        ? db.prepare('SELECT id FROM users WHERE id != ?').all(req.user.id)
        : db
            .prepare('SELECT id FROM users WHERE id != ? AND ruolo = ?')
            .all(req.user.id, broadcast_role);

    if (targets.length === 0) {
      return res.status(400).json({ error: 'Nessun destinatario trovato per questo broadcast.' });
    }

    const insertStmt = db.prepare(
      'INSERT INTO internal_messages (sender_id, recipient_id, oggetto, corpo, device_id, letto) VALUES (?, ?, ?, ?, ?, 0)'
    );
    const tx = db.transaction(() => {
      for (const t of targets) {
        insertStmt.run(req.user.id, t.id, cleanSubject, cleanBody, parsedDeviceId);
      }
    });
    tx();

    return res.status(201).json({
      ok: true,
      sent_count: targets.length,
      message: `Messaggio broadcast inviato a ${targets.length} utenti.`,
    });
  }

  const targetId = Number(recipient_id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: 'Seleziona un destinatario valido.' });
  }

  const allowedIds = new Set(getAllowedRecipients(req.user).map((u) => u.id));
  if (!allowedIds.has(targetId)) {
    return res.status(403).json({
      error: 'Destinatario non consentito per il tuo ruolo o organizzazione.',
    });
  }

  const resInsert = db
    .prepare(
      `
      INSERT INTO internal_messages (sender_id, recipient_id, oggetto, corpo, device_id, letto)
      VALUES (?, ?, ?, ?, ?, 0)
    `
    )
    .run(req.user.id, targetId, cleanSubject, cleanBody, parsedDeviceId);

  const created = db
    .prepare(
      `
      SELECT
        m.*,
        s.nome AS sender_nome, s.email AS sender_email, s.ruolo AS sender_ruolo,
        r.nome AS recipient_nome, r.email AS recipient_email, r.ruolo AS recipient_ruolo,
        d.nome AS device_nome
      FROM internal_messages m
      JOIN users s ON s.id = m.sender_id
      JOIN users r ON r.id = m.recipient_id
      LEFT JOIN devices d ON d.id = m.device_id
      WHERE m.id = ?
    `
    )
    .get(resInsert.lastInsertRowid);

  res.status(201).json({
    ok: true,
    mail: { ...created, letto: Boolean(created.letto) },
  });
});

/**
 * PATCH /api/messages/:id/read
 * Segna un messaggio come letto (destinatario o Admin).
 */
router.patch('/:id/read', requireAuth, (req, res) => {
  const msgId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM internal_messages WHERE id = ?').get(msgId);
  if (!existing) {
    return res.status(404).json({ error: 'Messaggio non trovato.' });
  }
  if (req.user.ruolo !== 'admin' && existing.recipient_id !== req.user.id) {
    return res.status(403).json({ error: 'Non sei autorizzato a modificare questo messaggio.' });
  }

  db.prepare('UPDATE internal_messages SET letto = 1 WHERE id = ?').run(msgId);
  res.json({ ok: true, id: msgId });
});

/**
 * DELETE /api/messages/:id
 * Elimina un messaggio (mittente, destinatario o Admin con controllo totale).
 */
router.delete('/:id', requireAuth, (req, res) => {
  const msgId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM internal_messages WHERE id = ?').get(msgId);
  if (!existing) {
    return res.status(404).json({ error: 'Messaggio non trovato.' });
  }
  if (
    req.user.ruolo !== 'admin' &&
    existing.sender_id !== req.user.id &&
    existing.recipient_id !== req.user.id
  ) {
    return res.status(403).json({ error: 'Non sei autorizzato a eliminare questo messaggio.' });
  }

  db.prepare('DELETE FROM internal_messages WHERE id = ?').run(msgId);
  res.json({ ok: true, deleted_id: msgId });
});

module.exports = router;
