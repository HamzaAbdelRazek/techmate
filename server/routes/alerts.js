const express = require('express');
const { db } = require('../db/database');
const { addClient, broadcastAlert, broadcastAlertResolved } = require('../services/sseHub');
const { requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * Verifica opzionale chiave API IoT per dispositivi/PLC esterni:
 * - Se IOT_API_KEY in .env è vuoto (default demo locale), consente chiamate aperte da curl/ESP32.
 * - Se IOT_API_KEY è valorizzato, richiede header X-API-Key corrispondente (oppure utente aziendale/admin autenticato dal simulatore UI).
 */
function checkIotAccess(req, res, next) {
  const configuredKey = (process.env.IOT_API_KEY || '').trim();
  if (!configuredKey) return next();

  // Consenti il simulatore UI se l'utente è già autenticato come aziendale o admin
  if (req.user && ['admin', 'operatore', 'esperto'].includes(req.user.ruolo)) {
    return next();
  }

  const providedKey = String(req.headers['x-api-key'] || '').trim();
  if (providedKey !== configuredKey) {
    return res.status(401).json({
      error: 'Chiave IoT non valida o mancante (header X-API-Key richiesto).',
    });
  }
  return next();
}

/**
 * POST /api/alert
 * Endpoint IoT / PLC reale (chiamabile da ESP32, Arduino, PLC, curl o simulatore UI).
 */
router.post('/alert', checkIotAccess, (req, res) => {
  const {
    device_id,
    codice_errore,
    valore_sensore = '',
    messaggio,
    livello,
  } = req.body || {};

  const deviceId = Number(device_id);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ error: 'Campo device_id obbligatorio e numerico.' });
  }

  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!device) {
    return res.status(404).json({ error: `Dispositivo con id=${deviceId} non trovato.` });
  }

  const cleanCode = String(codice_errore || 'ALLARME-GEN').trim();
  const cleanMsg = String(messaggio || `Anomalia rilevata (${cleanCode})`).trim();
  const cleanVal = String(valore_sensore || '').trim();
  const cleanLivello = livello === 'pre_allarme' ? 'pre_allarme' : 'allarme';

  const tx = db.transaction(() => {
    db.prepare('UPDATE devices SET stato_corrente = ? WHERE id = ?').run(
      cleanLivello,
      deviceId
    );

    const insertRes = db
      .prepare(
        `
        INSERT INTO sensor_alerts (device_id, codice_errore, valore_sensore, messaggio, livello, attivo)
        VALUES (?, ?, ?, ?, ?, 1)
      `
      )
      .run(deviceId, cleanCode, cleanVal, cleanMsg, cleanLivello);

    return db
      .prepare(
        `
        SELECT a.*, d.nome AS device_nome, d.modello AS device_modello,
               d.ambito, d.organization_id, d.stato_corrente
        FROM sensor_alerts a
        JOIN devices d ON d.id = a.device_id
        WHERE a.id = ?
      `
      )
      .get(insertRes.lastInsertRowid);
  });

  const alert = tx();
  broadcastAlert(alert.organization_id, alert);

  res.status(201).json({
    ok: true,
    message: `Allarme ${alert.codice_errore} registrato su ${alert.device_nome}.`,
    alert,
  });
});

/**
 * GET /api/alerts — RISERVATO A RUOLI AZIENDALI O ADMIN
 * Enforce rigoroso su organization_id dell'utente autenticato.
 */
router.get('/alerts', requireRole('admin', 'operatore', 'esperto'), (req, res) => {
  const { organization_id = 'org_fvg_demo', active = 'true' } = req.query;
  const effectiveOrg =
    req.user.ruolo === 'admin'
      ? organization_id
      : req.user.organization_id || 'org_fvg_demo';

  let where = "d.ambito = 'aziendale' AND d.organization_id = ?";
  const params = [effectiveOrg];

  if (active === 'true') {
    where += ' AND a.attivo = 1';
  }

  const alerts = db
    .prepare(
      `
      SELECT a.*, d.nome AS device_nome, d.modello AS device_modello, d.stato_corrente
      FROM sensor_alerts a
      JOIN devices d ON d.id = a.device_id
      WHERE ${where}
      ORDER BY a.id DESC
      LIMIT 20
    `
    )
    .all(...params);

  res.json({ alerts });
});

/**
 * GET /api/alerts/stream — Stream Server-Sent Events (SSE) protetto da token (?token=...)
 */
router.get('/alerts/stream', requireRole('admin', 'operatore', 'esperto'), (req, res) => {
  const effectiveOrg =
    req.user.ruolo === 'admin'
      ? req.query.organization_id || 'org_fvg_demo'
      : req.user.organization_id || 'org_fvg_demo';
  addClient(req, res, effectiveOrg);
});

/**
 * PATCH /api/alerts/:id/ack — RISERVATO A RUOLI AZIENDALI O ADMIN
 */
router.patch('/alerts/:id/ack', requireRole('admin', 'operatore', 'esperto'), (req, res) => {
  const alertId = Number(req.params.id);
  const existing = db
    .prepare(
      `
      SELECT a.*, d.organization_id
      FROM sensor_alerts a
      JOIN devices d ON d.id = a.device_id
      WHERE a.id = ?
    `
    )
    .get(alertId);

  if (!existing) {
    return res.status(404).json({ error: 'Allarme non trovato.' });
  }

  if (req.user.ruolo !== 'admin' && req.user.organization_id !== existing.organization_id) {
    return res.status(403).json({ error: 'Accesso negato: allarme di un altro stabilimento.' });
  }

  db.prepare('UPDATE sensor_alerts SET attivo = 0 WHERE id = ?').run(alertId);

  const remaining = db
    .prepare('SELECT COUNT(*) AS count FROM sensor_alerts WHERE device_id = ? AND attivo = 1')
    .get(existing.device_id).count;

  if (remaining === 0) {
    db.prepare("UPDATE devices SET stato_corrente = 'ok' WHERE id = ?").run(existing.device_id);
  }

  broadcastAlertResolved(existing.organization_id, {
    alert_id: alertId,
    device_id: existing.device_id,
    stato_corrente: remaining === 0 ? 'ok' : 'allarme',
  });

  res.json({ ok: true, alert_id: alertId, device_id: existing.device_id });
});

module.exports = router;
