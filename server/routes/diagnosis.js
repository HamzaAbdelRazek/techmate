const express = require('express');
const { db } = require('../db/database');
const { runDiagnosis, answerHowToUse, enrichSolution } = require('../services/diagnosisEngine');
const { inspectTextForDanger } = require('../services/safetyFilter');
const { broadcastAlertResolved } = require('../services/sseHub');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * POST /api/diagnosis/query
 * Esegue la diagnosi guidata su un dispositivo:
 * - Filtro deterministico sicurezza (alto_assistenza / keyword critiche)
 * - Ranking procedure (Datasheet -> Esperto -> Community per Trust Score)
 * - Estratti pertinenti dal datasheet
 */
router.post('/query', async (req, res, next) => {
  try {
    const { device_id, sintomo } = req.body;
    const deviceId = Number(device_id);

    if (!Number.isInteger(deviceId) || deviceId <= 0) {
      return res.status(400).json({ error: 'ID dispositivo obbligatorio e valido.' });
    }

    const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
    if (!device) {
      return res.status(404).json({ error: 'Dispositivo non trovato.' });
    }

    // Se l'utente è autenticato in azienda, verifica isolamento organizzazione
    if (
      device.ambito === 'aziendale' &&
      req.user &&
      req.user.ruolo !== 'admin' &&
      req.user.organization_id &&
      req.user.organization_id !== device.organization_id
    ) {
      return res.status(403).json({
        error: "Accesso negato: questo macchinario appartiene a un'altra organizzazione.",
      });
    }

    const solutions = db
      .prepare('SELECT * FROM solutions WHERE device_id = ?')
      .all(deviceId);

    const datasheets = db
      .prepare('SELECT * FROM datasheets WHERE device_id = ? ORDER BY id DESC')
      .all(deviceId);

    const result = await runDiagnosis({
      device,
      queryText: sintomo || '',
      solutions,
      datasheets,
    });

    res.json({
      device,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/diagnosis/how-to-use
 * Risponde alla sezione "Come si usa?" basandosi sui datasheet del dispositivo.
 */
router.post('/how-to-use', (req, res) => {
  const { device_id, domanda } = req.body;
  const deviceId = Number(device_id);

  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!device) {
    return res.status(404).json({ error: 'Dispositivo non trovato.' });
  }

  const datasheets = db
    .prepare('SELECT * FROM datasheets WHERE device_id = ? ORDER BY id DESC')
    .all(deviceId);

  const response = answerHowToUse({
    device,
    question: domanda || '',
    datasheets,
  });

  res.json({
    device: {
      id: device.id,
      nome: device.nome,
      marca: device.marca,
      modello: device.modello,
    },
    ...response,
  });
});

/**
 * POST /api/diagnosis/feedback
 * Gestisce il loop di apprendimento continuo:
 * - Usa sempre req.user.id se autenticato (mai spoofing user_id arbitrario)
 * - Verifica isolamento organization_id sui dispositivi aziendali
 */
router.post('/feedback', (req, res) => {
  const {
    device_id,
    solution_id,
    sintomo_segnalato,
    esito,
    note_utente,
    durata_secondi,
  } = req.body;

  const deviceId = Number(device_id);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ error: 'device_id non valido.' });
  }

  if (!['risolto', 'non_risolto', 'inviato_assistenza'].includes(esito)) {
    return res.status(400).json({
      error: "Esito non valido. Valori ammessi: 'risolto', 'non_risolto', 'inviato_assistenza'.",
    });
  }

  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!device) {
    return res.status(404).json({ error: 'Dispositivo non trovato.' });
  }

  if (device.ambito === 'aziendale') {
    if (!req.user) {
      return res.status(401).json({
        error: 'Effettua il login aziendale per registrare esiti sui macchinari.',
      });
    }
    if (req.user.ruolo !== 'admin' && req.user.organization_id !== device.organization_id) {
      return res.status(403).json({
        error: 'Accesso negato: macchinario di una diversa organizzazione.',
      });
    }
  }

  const parsedSolutionId = solution_id ? Number(solution_id) : null;
  const authoritativeUserId = req.user ? req.user.id : null;
  const duration = Math.max(1, Math.min(86400, Number(durata_secondi) || 30));

  const tx = db.transaction(() => {
    if (parsedSolutionId) {
      if (esito === 'risolto') {
        db.prepare('UPDATE solutions SET success_count = success_count + 1 WHERE id = ?').run(
          parsedSolutionId
        );
      } else if (esito === 'non_risolto') {
        db.prepare('UPDATE solutions SET fail_count = fail_count + 1 WHERE id = ?').run(
          parsedSolutionId
        );
      }
    }

    const logRes = db
      .prepare(
        `
        INSERT INTO diagnostics_log (
          device_id, user_id, solution_id, sintomo_segnalato, esito, note_utente, durata_secondi
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        deviceId,
        authoritativeUserId,
        parsedSolutionId,
        (sintomo_segnalato || 'Diagnosi guidata').trim(),
        esito,
        (note_utente || '').trim(),
        duration
      );

    if (esito === 'risolto') {
      db.prepare("UPDATE devices SET stato_corrente = 'ok' WHERE id = ?").run(deviceId);
      db.prepare('UPDATE sensor_alerts SET attivo = 0 WHERE device_id = ? AND attivo = 1').run(
        deviceId
      );
    }

    const updatedDevice = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
    const updatedSolution = parsedSolutionId
      ? db.prepare('SELECT * FROM solutions WHERE id = ?').get(parsedSolutionId)
      : null;
    const insertedLog = db
      .prepare('SELECT * FROM diagnostics_log WHERE id = ?')
      .get(logRes.lastInsertRowid);

    return { updatedDevice, updatedSolution, insertedLog };
  });

  const { updatedDevice, updatedSolution, insertedLog } = tx();

  if (esito === 'risolto' && updatedDevice.ambito === 'aziendale') {
    broadcastAlertResolved(updatedDevice.organization_id, {
      device_id: updatedDevice.id,
      stato_corrente: 'ok',
    });
  }

  res.status(201).json({
    log: insertedLog,
    device: updatedDevice,
    solution: updatedSolution ? enrichSolution(updatedSolution) : null,
  });
});

/**
 * PATCH /api/diagnosis/feedback/:logId/note
 * Aggiorna la nota opzionale lasciata dall'utente dopo la diagnosi o nel Report Assistenza.
 * Verifica la proprietà del log (owner o admin).
 */
router.patch('/feedback/:logId/note', (req, res) => {
  const logId = Number(req.params.logId);
  const { note_utente } = req.body;
  const existing = db.prepare('SELECT * FROM diagnostics_log WHERE id = ?').get(logId);
  if (!existing) {
    return res.status(404).json({ error: 'Record diagnosi non trovato.' });
  }

  if (existing.user_id !== null) {
    if (!req.user) {
      return res.status(401).json({ error: 'Accesso richiesto per modificare questa nota.' });
    }
    if (req.user.ruolo !== 'admin' && req.user.id !== existing.user_id) {
      return res.status(403).json({ error: 'Puoi modificare solo le note dei tuoi interventi.' });
    }
  }

  db.prepare('UPDATE diagnostics_log SET note_utente = ? WHERE id = ?').run(
    (note_utente || '').trim(),
    logId
  );

  const updated = db.prepare('SELECT * FROM diagnostics_log WHERE id = ?').get(logId);
  res.json({ log: updated });
});

/**
 * POST /api/diagnosis/community-solution — RICHIEDE AUTENTICAZIONE (Domestico / Admin)
 * Consente in modalità Domestica di condividere una nuova soluzione della community
 * dopo il superamento del controllo deterministico anti-rischio.
 */
router.post('/community-solution', requireAuth, (req, res) => {
  if (req.user.ruolo !== 'domestico' && req.user.ruolo !== 'admin') {
    return res.status(403).json({
      error: 'Solo gli utenti domestici possono pubblicare soluzioni nella Community Casa.',
    });
  }

  const {
    device_id,
    sintomo_o_codice_errore,
    titolo_breve,
    passi,
    autore_nome,
  } = req.body;

  const deviceId = Number(device_id);
  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!device) {
    return res.status(404).json({ error: 'Dispositivo non trovato.' });
  }

  if (device.ambito !== 'domestico') {
    return res.status(403).json({
      error:
        'Le soluzioni community anonime sono consentite solo in modalità TechMate Casa. In Azienda utilizza la proposta operatore o il Pannello Esperto.',
    });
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
      error: 'Inserisci sintomo, titolo breve e almeno un passaggio operativo.',
    });
  }

  const fullText = `${cleanSymptom} ${cleanTitle} ${stepsArray.join(' ')}`;
  const dangerCheck = inspectTextForDanger(fullText);
  if (dangerCheck.isDangerous) {
    return res.status(422).json({
      blocked_by_safety: true,
      error:
        'Soluzione non pubblicabile nella community: il testo contiene riferimenti ad alto rischio (' +
        dangerCheck.matchedTerms.join(', ') +
        "). Per questi guasti è necessario l'intervento dell'assistenza tecnica.",
      safety_categories: dangerCheck.categories,
    });
  }

  const result = db
    .prepare(
      `
      INSERT INTO solutions (
        device_id, sintomo_o_codice_errore, titolo_breve, descrizione_passi,
        livello_rischio, origine, success_count, fail_count, validata_da_esperto,
        stato_validazione, autore_nome
      ) VALUES (?, ?, ?, ?, 'basso', 'community', 1, 0, 0, 'approvata', ?)
    `
    )
    .run(
      deviceId,
      cleanSymptom,
      cleanTitle,
      JSON.stringify(stepsArray),
      (autore_nome || 'Utente Community Anonimo').trim()
    );

  const created = db.prepare('SELECT * FROM solutions WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({
    solution: enrichSolution(created),
  });
});

/**
 * POST /api/diagnosis/operator-proposal — FLUSSO AZIENDALE OPERATORE -> ESPERTO
 * Consente a un Operatore aziendale di inviare una nuova nota/procedura dal campo
 * in stato 'in_attesa' affinché l'Esperto Senior possa approvarla o rifiutarla dal Pannello Esperto.
 */
router.post('/operator-proposal', requireRole('operatore', 'esperto', 'admin'), (req, res) => {
  const {
    device_id,
    sintomo_o_codice_errore,
    titolo_breve,
    passi,
    livello_rischio = 'basso',
  } = req.body;

  const deviceId = Number(device_id);
  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!device) {
    return res.status(404).json({ error: 'Macchinario non trovato.' });
  }

  if (device.ambito !== 'aziendale') {
    return res.status(400).json({
      error: 'Le proposte operatore sono riservate ai macchinari aziendali.',
    });
  }

  if (req.user.ruolo !== 'admin' && req.user.organization_id !== device.organization_id) {
    return res.status(403).json({
      error: 'Accesso negato: questo macchinario appartiene a un altro stabilimento.',
    });
  }

  const cleanSymptom = (sintomo_o_codice_errore || '').trim();
  const cleanTitle = (titolo_breve || '').trim();
  const cleanRisk = ['basso', 'medio', 'alto_assistenza'].includes(livello_rischio)
    ? livello_rischio
    : 'basso';

  const stepsArray = Array.isArray(passi)
    ? passi.map((s) => String(s).trim()).filter(Boolean)
    : String(passi || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

  if (!cleanSymptom || !cleanTitle || stepsArray.length === 0) {
    return res.status(400).json({
      error: 'Inserisci sintomo/codice errore, titolo breve e almeno un passaggio operativo.',
    });
  }

  const result = db
    .prepare(
      `
      INSERT INTO solutions (
        device_id, sintomo_o_codice_errore, titolo_breve, descrizione_passi,
        livello_rischio, origine, success_count, fail_count, validata_da_esperto,
        stato_validazione, autore_nome
      ) VALUES (?, ?, ?, ?, ?, 'esperto', 0, 0, 0, 'in_attesa', ?)
    `
    )
    .run(
      deviceId,
      cleanSymptom,
      cleanTitle,
      JSON.stringify(stepsArray),
      cleanRisk,
      `${req.user.nome} (Proposta Operatore)`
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
    message: 'Proposta inviata alla coda di validazione del Pannello Esperto!',
  });
});

module.exports = router;
