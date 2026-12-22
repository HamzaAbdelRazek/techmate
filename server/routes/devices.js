const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { db, DATASHEETS_DIR, UPLOADS_DIR } = require('../db/database');
const {
  generateDeviceQr,
  ensureDeviceQr,
  regenerateAllDeviceQrs,
} = require('../services/qrService');
const { extractTextFromPdf } = require('../services/pdfService');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// Configurazione multer per upload PDF datasheet in locale (riservato Admin / Esperto)
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, DATASHEETS_DIR),
  filename: (_req, file, cb) => {
    const safeName = file.originalname
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 80);
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const uploadPdf = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' ||
      path.extname(file.originalname).toLowerCase() === '.pdf';
    if (!isPdf) {
      return cb(new Error('Sono ammessi solo file PDF per i datasheet.'));
    }
    cb(null, true);
  },
});

function safeUnlinkUpload(relativeUrl) {
  if (!relativeUrl || typeof relativeUrl !== 'string') return;
  if (!relativeUrl.startsWith('/uploads/')) return;
  const subPath = relativeUrl.replace(/^\/uploads\//, '');
  const fullPath = path.resolve(UPLOADS_DIR, subPath);
  if (!fullPath.startsWith(path.resolve(UPLOADS_DIR))) return;
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch {
    // Ignora errori cleanup su Windows
  }
}

/**
 * GET /api/devices
 * - ambito=domestico&mine=true (con utente autenticato) -> solo i dispositivi scelti dall'utente (con nickname)
 * - ambito=domestico -> intero catalogo dispositivi domestici (con is_selected e nickname)
 * - ambito=aziendale -> macchinari aziendali isolati per organization_id
 * - ambito=all (solo Admin) -> tutti i dispositivi della piattaforma
 */
router.get('/', (req, res) => {
  const { ambito, organization_id, mine } = req.query;
  const userId = req.user?.id || null;

  if (ambito === 'all') {
    if (!req.user || req.user.ruolo !== 'admin') {
      return res.status(403).json({
        error: 'Solo un Amministratore può visualizzare il catalogo completo di tutti gli ambiti.',
      });
    }
    const allDevices = db
      .prepare(
        `
        SELECT
          d.*,
          (SELECT COUNT(*) FROM datasheets ds WHERE ds.device_id = d.id) AS datasheets_count,
          (SELECT COUNT(*) FROM solutions s WHERE s.device_id = d.id AND s.stato_validazione = 'approvata') AS solutions_count,
          (SELECT COUNT(*) FROM user_devices ud WHERE ud.device_id = d.id) AS owners_count,
          (SELECT COUNT(*) FROM sensor_alerts a WHERE a.device_id = d.id AND a.attivo = 1) AS active_alerts_count
        FROM devices d
        ORDER BY d.ambito ASC, d.id ASC
      `
      )
      .all();
    return res.json({ devices: allDevices });
  }

  let whereClause = '1 = 1';
  const params = [];

  if (ambito === 'domestico') {
    whereClause += " AND d.ambito = 'domestico' AND d.organization_id IS NULL";
    if (mine === 'true') {
      if (!userId) {
        return res.json({ devices: [] });
      }
      whereClause +=
        ' AND EXISTS (SELECT 1 FROM user_devices ud WHERE ud.device_id = d.id AND ud.user_id = ?)';
      params.push(userId);
    }
  } else if (ambito === 'aziendale') {
    whereClause += " AND d.ambito = 'aziendale'";
    // Se loggato come operatore/esperto, forza rigorosamente la sua organization_id
    const effectiveOrg =
      req.user && req.user.ruolo !== 'admin' && req.user.organization_id
        ? req.user.organization_id
        : organization_id;
    if (effectiveOrg) {
      whereClause += ' AND d.organization_id = ?';
      params.push(effectiveOrg);
    }
  }

  const devices = db
    .prepare(
      `
      SELECT
        d.*,
        (SELECT COUNT(*) FROM datasheets ds WHERE ds.device_id = d.id) AS datasheets_count,
        (SELECT COUNT(*) FROM solutions s WHERE s.device_id = d.id AND s.stato_validazione = 'approvata') AS solutions_count,
        (SELECT COUNT(*) FROM user_devices ud WHERE ud.device_id = d.id) AS owners_count,
        (SELECT COUNT(*) FROM sensor_alerts a WHERE a.device_id = d.id AND a.attivo = 1) AS active_alerts_count,
        CASE WHEN ? IS NOT NULL AND EXISTS (
          SELECT 1 FROM user_devices ud WHERE ud.device_id = d.id AND ud.user_id = ?
        ) THEN 1 ELSE 0 END AS is_selected,
        COALESCE((
          SELECT ud.nickname FROM user_devices ud WHERE ud.device_id = d.id AND ud.user_id = ?
        ), '') AS nickname
      FROM devices d
      WHERE ${whereClause}
      ORDER BY
        CASE d.stato_corrente WHEN 'allarme' THEN 1 WHEN 'pre_allarme' THEN 2 ELSE 3 END,
        d.id ASC
    `
    )
    .all(userId, userId, userId, ...params)
    .map((d) => ({ ...d, is_selected: Boolean(d.is_selected) }));

  res.json({ devices });
});

/**
 * POST /api/devices/regenerate-qrs — RISERVATO SOLO AD ADMIN
 * Rigenera tutti i PNG QR Code usando l'URL base indicato (es. IP LAN per demo fiera con smartphone).
 */
router.post('/regenerate-qrs', requireRole('admin'), async (req, res, next) => {
  try {
    const rawBaseUrl = String(req.body?.base_url || process.env.FRONTEND_URL || 'http://localhost:5173').trim();
    if (!/^https?:\/\/.+/i.test(rawBaseUrl)) {
      return res.status(400).json({
        error: 'Inserisci un URL valido che inizi con http:// o https:// (es. http://192.168.1.50:5173).',
      });
    }

    const ids = db
      .prepare('SELECT id FROM devices ORDER BY id ASC')
      .all()
      .map((r) => r.id);

    const summary = await regenerateAllDeviceQrs(ids, rawBaseUrl);
    const updateQr = db.prepare('UPDATE devices SET qr_code_path = ? WHERE id = ?');
    for (const item of summary.items) {
      updateQr.run(item.qrCodePath, item.device_id);
    }

    // Aggiorna anche in memoria l'URL per le successive generazioni della sessione corrente
    process.env.FRONTEND_URL = summary.base_url;

    res.json({
      ok: true,
      base_url: summary.base_url,
      regenerated_count: summary.count,
      message: `Rigenerati ${summary.count} QR Code con destinazione ${summary.base_url}/diagnosi/:id.`,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/devices/my-devices
 * Consente all'utente domestico autenticato di scegliere un dispositivo dal catalogo ufficiale
 * e aggiungerlo alla propria lista "I Miei Dispositivi" (con nickname/stanza opzionale).
 */
router.post('/my-devices', requireAuth, (req, res) => {
  if (req.user.ruolo !== 'domestico' && req.user.ruolo !== 'admin') {
    return res.status(403).json({
      error: 'Solo gli utenti domestici possono associare dispositivi dal catalogo Casa.',
    });
  }

  const deviceId = Number(req.body?.device_id);
  const nickname = String(req.body?.nickname || '').trim().slice(0, 60);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ error: 'ID dispositivo non valido.' });
  }

  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!device || device.ambito !== 'domestico') {
    return res.status(404).json({ error: 'Dispositivo non trovato nel catalogo domestico.' });
  }

  db.prepare(
    'INSERT OR IGNORE INTO user_devices (user_id, device_id, nickname) VALUES (?, ?, ?)'
  ).run(req.user.id, deviceId, nickname);

  res.status(201).json({
    ok: true,
    device_id: deviceId,
    nickname,
    message: `"${device.nome}" aggiunto ai tuoi dispositivi.`,
  });
});

/**
 * PATCH /api/devices/my-devices/:deviceId
 * Aggiorna l'etichetta/stanza personalizzata (es. "Lavatrice Lavanderia", "TV Salotto")
 * di un dispositivo scelto dall'utente domestico.
 */
router.patch('/my-devices/:deviceId', requireAuth, (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const nickname = String(req.body?.nickname || '').trim().slice(0, 60);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ error: 'ID dispositivo non valido.' });
  }

  const link = db
    .prepare('SELECT id FROM user_devices WHERE user_id = ? AND device_id = ?')
    .get(req.user.id, deviceId);
  if (!link) {
    return res.status(404).json({ error: 'Dispositivo non presente nella tua lista personale.' });
  }

  db.prepare('UPDATE user_devices SET nickname = ? WHERE user_id = ? AND device_id = ?').run(
    nickname,
    req.user.id,
    deviceId
  );

  res.json({ ok: true, device_id: deviceId, nickname });
});

/**
 * DELETE /api/devices/my-devices/:deviceId
 * Rimuove un dispositivo dalla lista personale dell'utente domestico (senza eliminarlo dal catalogo).
 */
router.delete('/my-devices/:deviceId', requireAuth, (req, res) => {
  const deviceId = Number(req.params.deviceId);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    return res.status(400).json({ error: 'ID dispositivo non valido.' });
  }

  db.prepare('DELETE FROM user_devices WHERE user_id = ? AND device_id = ?').run(
    req.user.id,
    deviceId
  );

  res.json({ ok: true, device_id: deviceId });
});

/**
 * GET /api/devices/:id
 * Restituisce dettaglio dispositivo, datasheet, sintomi/codici rapidi suggeriti e allarmi attivi.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const deviceId = Number(req.params.id);
    if (!Number.isInteger(deviceId) || deviceId <= 0) {
      return res.status(400).json({ error: 'ID dispositivo non valido.' });
    }

    const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
    if (!device) {
      return res.status(404).json({ error: 'Dispositivo non trovato.' });
    }

    const requestedOrg = req.query.organization_id;
    if (
      device.ambito === 'aziendale' &&
      requestedOrg &&
      device.organization_id !== requestedOrg &&
      req.user?.ruolo !== 'admin'
    ) {
      return res.status(403).json({
        error: "Accesso negato: questo macchinario appartiene a un'altra organizzazione.",
      });
    }

    const qrInfo = await ensureDeviceQr(device);
    if (device.qr_code_path !== qrInfo.qrCodePath) {
      db.prepare('UPDATE devices SET qr_code_path = ? WHERE id = ?').run(
        qrInfo.qrCodePath,
        device.id
      );
      device.qr_code_path = qrInfo.qrCodePath;
    }

    const datasheets = db
      .prepare('SELECT * FROM datasheets WHERE device_id = ? ORDER BY id DESC')
      .all(deviceId);

    const rawSolutions = db
      .prepare(
        `
        SELECT DISTINCT sintomo_o_codice_errore, livello_rischio
        FROM solutions
        WHERE device_id = ? AND stato_validazione = 'approvata'
        ORDER BY CASE livello_rischio WHEN 'basso' THEN 1 WHEN 'medio' THEN 2 ELSE 3 END, id ASC
      `
      )
      .all(deviceId);

    const quickSymptomMap = new Map();
    for (const row of rawSolutions) {
      const key = row.sintomo_o_codice_errore.trim();
      const existing = quickSymptomMap.get(key);
      if (!existing || row.livello_rischio === 'alto_assistenza') {
        quickSymptomMap.set(key, {
          label: key,
          livello_rischio: row.livello_rischio,
        });
      }
    }

    const activeAlerts = db
      .prepare(
        'SELECT * FROM sensor_alerts WHERE device_id = ? AND attivo = 1 ORDER BY id DESC'
      )
      .all(deviceId);

    const userLink = req.user
      ? db
          .prepare('SELECT nickname FROM user_devices WHERE user_id = ? AND device_id = ?')
          .get(req.user.id, deviceId)
      : null;

    res.json({
      device: {
        ...device,
        is_selected: Boolean(userLink),
        nickname: userLink?.nickname || '',
      },
      qr_target_url: qrInfo.targetUrl,
      datasheets,
      quick_symptoms: Array.from(quickSymptomMap.values()),
      active_alerts: activeAlerts,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/devices — RISERVATO SOLO AD ADMIN
 * Crea un nuovo dispositivo nel catalogo (domestico o aziendale), opzionale PDF datasheet e QR Code reale.
 */
router.post('/', requireRole('admin'), uploadPdf.single('datasheet_pdf'), async (req, res, next) => {
  try {
    const {
      nome,
      marca,
      modello,
      categoria,
      ambito,
      organization_id,
      titolo_documento,
      testo_estratto,
    } = req.body;

    if (!nome?.trim() || !marca?.trim() || !modello?.trim() || !categoria?.trim()) {
      return res.status(400).json({
        error: 'Compila tutti i campi obbligatori: nome, marca, modello e categoria.',
      });
    }

    const cleanAmbito = ambito === 'aziendale' ? 'aziendale' : 'domestico';
    const cleanOrgId =
      cleanAmbito === 'aziendale' ? organization_id || 'org_fvg_demo' : null;

    const result = db
      .prepare(
        `
        INSERT INTO devices (nome, marca, modello, categoria, ambito, organization_id, stato_corrente)
        VALUES (?, ?, ?, ?, ?, ?, 'ok')
      `
      )
      .run(
        nome.trim(),
        marca.trim(),
        modello.trim(),
        categoria.trim(),
        cleanAmbito,
        cleanOrgId
      );

    const deviceId = Number(result.lastInsertRowid);

    const qrInfo = await generateDeviceQr(deviceId);
    db.prepare('UPDATE devices SET qr_code_path = ? WHERE id = ?').run(
      qrInfo.qrCodePath,
      deviceId
    );

    let datasheetCreated = null;
    let pdfWarning = null;

    const manualText = (testo_estratto || '').trim();
    if (req.file || manualText) {
      let extractedFromPdf = '';
      let filePdfUrl = null;

      if (req.file) {
        filePdfUrl = `/uploads/datasheets/${req.file.filename}`;
        const parsed = await extractTextFromPdf(req.file.path);
        extractedFromPdf = parsed.text;
        pdfWarning = parsed.warning;
      }

      const finalText = [manualText, extractedFromPdf].filter(Boolean).join('\n\n');
      const docTitle =
        (titolo_documento || '').trim() ||
        (req.file ? req.file.originalname : `Datasheet ${nome.trim()}`);

      const dsResult = db
        .prepare(
          `
          INSERT INTO datasheets (device_id, titolo_documento, file_pdf_url, testo_estratto)
          VALUES (?, ?, ?, ?)
        `
        )
        .run(deviceId, docTitle, filePdfUrl, finalText);

      datasheetCreated = db
        .prepare('SELECT * FROM datasheets WHERE id = ?')
        .get(dsResult.lastInsertRowid);
    }

    const createdDevice = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);

    res.status(201).json({
      device: createdDevice,
      qr_target_url: qrInfo.targetUrl,
      datasheet: datasheetCreated,
      warning: pdfWarning,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/devices/:id — RISERVATO SOLO AD ADMIN
 * Consente all'Admin di aggiornare nome, marca, modello e categoria di un dispositivo in catalogo.
 */
router.patch('/:id', requireRole('admin'), (req, res) => {
  const deviceId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  if (!existing) {
    return res.status(404).json({ error: 'Dispositivo non trovato.' });
  }

  const nome = (req.body.nome ?? existing.nome).trim();
  const marca = (req.body.marca ?? existing.marca).trim();
  const modello = (req.body.modello ?? existing.modello).trim();
  const categoria = (req.body.categoria ?? existing.categoria).trim();

  if (!nome || !marca || !modello || !categoria) {
    return res.status(400).json({ error: 'Nome, marca, modello e categoria non possono essere vuoti.' });
  }

  db.prepare(
    'UPDATE devices SET nome = ?, marca = ?, modello = ?, categoria = ? WHERE id = ?'
  ).run(nome, marca, modello, categoria, deviceId);

  const updated = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
  res.json({ device: updated });
});

/**
 * DELETE /api/devices/:id — RISERVATO SOLO AD ADMIN
 * Rimuove un dispositivo dal catalogo e pulisce fisicamente QR PNG e PDF associati da disco.
 */
router.delete('/:id', requireRole('admin'), (req, res) => {
  const deviceId = Number(req.params.id);
  const existing = db.prepare('SELECT id, nome, qr_code_path FROM devices WHERE id = ?').get(deviceId);
  if (!existing) {
    return res.status(404).json({ error: 'Dispositivo non trovato.' });
  }

  const datasheets = db
    .prepare('SELECT file_pdf_url FROM datasheets WHERE device_id = ?')
    .all(deviceId);

  db.prepare('DELETE FROM devices WHERE id = ?').run(deviceId);

  // Pulizia file orfani su disco
  safeUnlinkUpload(existing.qr_code_path);
  for (const ds of datasheets) {
    safeUnlinkUpload(ds.file_pdf_url);
  }

  res.json({ ok: true, deleted_id: deviceId });
});

/**
 * GET /api/devices/:id/qr
 */
router.get('/:id/qr', async (req, res, next) => {
  try {
    const deviceId = Number(req.params.id);
    const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
    if (!device) {
      return res.status(404).json({ error: 'Dispositivo non trovato.' });
    }

    const qrInfo = await ensureDeviceQr(device);
    if (device.qr_code_path !== qrInfo.qrCodePath) {
      db.prepare('UPDATE devices SET qr_code_path = ? WHERE id = ?').run(
        qrInfo.qrCodePath,
        device.id
      );
    }

    res.json({
      device_id: device.id,
      nome: device.nome,
      marca: device.marca,
      modello: device.modello,
      qr_code_path: qrInfo.qrCodePath,
      target_url: qrInfo.targetUrl,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/devices/:id/datasheets — RISERVATO SOLO AD ADMIN O ESPERTO AZIENDALE
 * Gli utenti domestici e gli operatori NON possono caricare o modificare datasheet.
 */
router.post(
  '/:id/datasheets',
  requireRole('admin', 'esperto'),
  uploadPdf.single('datasheet_pdf'),
  async (req, res, next) => {
    try {
      const deviceId = Number(req.params.id);
      const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(deviceId);
      if (!device) {
        return res.status(404).json({ error: 'Dispositivo non trovato.' });
      }

      if (req.user.ruolo === 'esperto') {
        if (
          device.ambito !== 'aziendale' ||
          device.organization_id !== req.user.organization_id
        ) {
          return res.status(403).json({
            error:
              'Un Esperto può caricare datasheet solo per i macchinari della propria azienda.',
          });
        }
      }

      const manualText = (req.body.testo_estratto || '').trim();
      if (!req.file && !manualText) {
        return res.status(400).json({
          error: 'Carica un file PDF oppure inserisci il testo estratto del datasheet.',
        });
      }

      let extractedFromPdf = '';
      let filePdfUrl = null;
      let pdfWarning = null;

      if (req.file) {
        filePdfUrl = `/uploads/datasheets/${req.file.filename}`;
        const parsed = await extractTextFromPdf(req.file.path);
        extractedFromPdf = parsed.text;
        pdfWarning = parsed.warning;
      }

      const finalText = [manualText, extractedFromPdf].filter(Boolean).join('\n\n');
      const docTitle =
        (req.body.titolo_documento || '').trim() ||
        (req.file ? req.file.originalname : `Datasheet ${device.nome}`);

      const dsResult = db
        .prepare(
          `
          INSERT INTO datasheets (device_id, titolo_documento, file_pdf_url, testo_estratto)
          VALUES (?, ?, ?, ?)
        `
        )
        .run(deviceId, docTitle, filePdfUrl, finalText);

      const datasheet = db
        .prepare('SELECT * FROM datasheets WHERE id = ?')
        .get(dsResult.lastInsertRowid);

      res.status(201).json({
        datasheet,
        warning: pdfWarning,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/devices/:deviceId/datasheets/:dsId — RISERVATO SOLO AD ADMIN
 * Consente all'Admin di eliminare un datasheet (e il relativo PDF fisico).
 */
router.delete('/:deviceId/datasheets/:dsId', requireRole('admin'), (req, res) => {
  const deviceId = Number(req.params.deviceId);
  const dsId = Number(req.params.dsId);
  const existing = db
    .prepare('SELECT id, file_pdf_url FROM datasheets WHERE id = ? AND device_id = ?')
    .get(dsId, deviceId);
  if (!existing) {
    return res.status(404).json({ error: 'Datasheet non trovato.' });
  }
  db.prepare('DELETE FROM datasheets WHERE id = ?').run(dsId);
  safeUnlinkUpload(existing.file_pdf_url);
  res.json({ ok: true, deleted_id: dsId });
});

module.exports = router;
