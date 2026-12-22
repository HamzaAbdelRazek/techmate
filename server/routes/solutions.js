const express = require('express');
const { db } = require('../db/database');
const { enrichSolution } = require('../services/diagnosisEngine');
const { requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * GET /api/solutions
 * Usato dal Pannello Esperto (solo macchinari aziendali) e dal Pannello Admin (anche domestico/community).
 */
router.get('/', requireRole('admin', 'esperto'), (req, res) => {
  const {
    organization_id = 'org_fvg_demo',
    stato_validazione,
    device_id,
    scope,
    origine,
  } = req.query;

  let where = '1 = 1';
  const params = [];

  if (req.user.ruolo === 'esperto' || scope !== 'all') {
    const targetOrg =
      req.user.ruolo === 'esperto' ? req.user.organization_id : organization_id;
    where += " AND d.ambito = 'aziendale' AND d.organization_id = ?";
    params.push(targetOrg);
  }

  if (stato_validazione) {
    where += ' AND s.stato_validazione = ?';
    params.push(stato_validazione);
  }
  if (device_id) {
    where += ' AND s.device_id = ?';
    params.push(Number(device_id));
  }
  if (origine) {
    where += ' AND s.origine = ?';
    params.push(origine);
  }

  const rows = db
    .prepare(
      `
      SELECT s.*, d.nome AS device_nome, d.modello AS device_modello, d.ambito AS device_ambito
      FROM solutions s
      JOIN devices d ON d.id = s.device_id
      WHERE ${where}
      ORDER BY s.created_at DESC, s.id DESC
    `
    )
    .all(...params);

  res.json({
    solutions: rows.map((row) => enrichSolution(row)),
  });
});

/**
 * POST /api/solutions — RISERVATO AD ADMIN O ESPERTO AZIENDALE
 */
router.post('/', requireRole('admin', 'esperto'), (req, res) => {
  const {
    device_id,
    sintomo_o_codice_errore,
    titolo_breve,
    passi,
    livello_rischio = 'basso',
    autore_nome,
    origine = 'esperto',
  } = req.body;

  const deviceId = Number(device_id);
  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!device) {
    return res.status(404).json({ error: 'Dispositivo/macchinario non trovato.' });
  }

  if (req.user.ruolo === 'esperto') {
    if (
      device.ambito !== 'aziendale' ||
      device.organization_id !== req.user.organization_id
    ) {
      return res.status(403).json({
        error: 'Operazione non consentita: il macchinario non appartiene alla tua organizzazione.',
      });
    }
  }

  if (!['basso', 'medio', 'alto_assistenza'].includes(livello_rischio)) {
    return res.status(400).json({ error: 'livello_rischio non valido.' });
  }

  const cleanSymptom = (sintomo_o_codice_errore || '').trim();
  const cleanTitle = (titolo_breve || '').trim();
  const stepsArray = Array.isArray(passi)
    ? passi.map((s) => String(s).trim()).filter(Boolean)
    : String(passi || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

  if (!cleanSymptom || !cleanTitle || stepsArray.length === 0) {
    return res.status(400).json({
      error: 'Compila sintomo/codice errore, titolo breve e almeno un passaggio numerato.',
    });
  }

  const cleanOrigine = ['ufficiale_datasheet', 'esperto'].includes(origine)
    ? origine
    : req.user.ruolo === 'admin'
    ? 'ufficiale_datasheet'
    : 'esperto';

  const result = db
    .prepare(
      `
      INSERT INTO solutions (
        device_id, sintomo_o_codice_errore, titolo_breve, descrizione_passi,
        livello_rischio, origine, success_count, fail_count, validata_da_esperto,
        stato_validazione, autore_nome
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 1, 'approvata', ?)
    `
    )
    .run(
      deviceId,
      cleanSymptom,
      cleanTitle,
      JSON.stringify(stepsArray),
      livello_rischio,
      cleanOrigine,
      (autore_nome || req.user.nome || 'TechMate').trim()
    );

  const created = db
    .prepare(
      `
      SELECT s.*, d.nome AS device_nome, d.modello AS device_modello
      FROM solutions s
      JOIN devices d ON d.id = s.device_id
      WHERE s.id = ?
    `
    )
    .get(result.lastInsertRowid);

  res.status(201).json({
    solution: enrichSolution(created),
  });
});

/**
 * PATCH /api/solutions/:id/validate — RISERVATO AD ADMIN O ESPERTO AZIENDALE
 */
router.patch('/:id/validate', requireRole('admin', 'esperto'), (req, res) => {
  const solutionId = Number(req.params.id);
  const { azione } = req.body;

  if (!['approva', 'rifiuta'].includes(azione)) {
    return res.status(400).json({ error: "Azione non valida: usa 'approva' o 'rifiuta'." });
  }

  const existing = db
    .prepare(
      `
      SELECT s.*, d.organization_id, d.ambito
      FROM solutions s
      JOIN devices d ON d.id = s.device_id
      WHERE s.id = ?
    `
    )
    .get(solutionId);

  if (!existing) {
    return res.status(404).json({ error: 'Soluzione non trovata.' });
  }

  if (
    req.user.ruolo === 'esperto' &&
    (existing.ambito !== 'aziendale' || existing.organization_id !== req.user.organization_id)
  ) {
    return res.status(403).json({
      error: 'Accesso negato: soluzione appartenente a un altro contesto.',
    });
  }

  if (azione === 'approva') {
    db.prepare(
      "UPDATE solutions SET validata_da_esperto = 1, stato_validazione = 'approvata' WHERE id = ?"
    ).run(solutionId);
  } else {
    db.prepare(
      "UPDATE solutions SET validata_da_esperto = 0, stato_validazione = 'rifiutata' WHERE id = ?"
    ).run(solutionId);
  }

  const updated = db
    .prepare(
      `
      SELECT s.*, d.nome AS device_nome, d.modello AS device_modello
      FROM solutions s
      JOIN devices d ON d.id = s.device_id
      WHERE s.id = ?
    `
    )
    .get(solutionId);

  res.json({
    solution: enrichSolution(updated),
  });
});

/**
 * DELETE /api/solutions/:id — RISERVATO SOLO AD ADMIN (moderazione Community o rimozione procedure)
 */
router.delete('/:id', requireRole('admin'), (req, res) => {
  const solutionId = Number(req.params.id);
  const existing = db.prepare('SELECT id, titolo_breve FROM solutions WHERE id = ?').get(solutionId);
  if (!existing) {
    return res.status(404).json({ error: 'Soluzione non trovata.' });
  }
  db.prepare('DELETE FROM solutions WHERE id = ?').run(solutionId);
  res.json({ ok: true, deleted_id: solutionId });
});

module.exports = router;
