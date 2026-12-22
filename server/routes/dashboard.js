const express = require('express');
const { db } = require('../db/database');
const { requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * GET /api/dashboard?ambito=domestico|aziendale&organization_id=org_fvg_demo
 * Calcola tutti i KPI direttamente da SQLite con isolamento organizzazione e privacy domestica.
 */
router.get('/', (req, res) => {
  const { ambito = 'domestico', organization_id = 'org_fvg_demo' } = req.query;
  const isCorporate = ambito === 'aziendale';

  // I dati KPI e lo storico aziendale sono strettamente isolati ai soli utenti dell'azienda o Admin
  if (isCorporate) {
    if (!req.user) {
      return res.status(401).json({
        error: 'Effettua il login aziendale (Operatore, Esperto o Admin) per consultare la Dashboard Azienda.',
      });
    }
    if (!['admin', 'operatore', 'esperto'].includes(req.user.ruolo)) {
      return res.status(403).json({
        error: 'Accesso negato: la Dashboard Azienda contiene dati privati riservati al personale aziendale.',
      });
    }
  }

  const effectiveOrg =
    isCorporate && req.user?.ruolo !== 'admin'
      ? req.user.organization_id || organization_id
      : organization_id;

  const deviceFilter = isCorporate
    ? "d.ambito = 'aziendale' AND d.organization_id = ?"
    : "d.ambito = 'domestico' AND d.organization_id IS NULL";
  const filterParams = isCorporate ? [effectiveOrg] : [];

  // 1. KPI principali da diagnostics_log
  const summary = db
    .prepare(
      `
      SELECT
        COUNT(*) AS totale_interventi,
        SUM(CASE WHEN l.esito = 'risolto' THEN 1 ELSE 0 END) AS risolti_senza_assistenza,
        SUM(CASE WHEN l.esito = 'non_risolto' THEN 1 ELSE 0 END) AS tentativi_non_risolti,
        SUM(CASE WHEN l.esito = 'inviato_assistenza' THEN 1 ELSE 0 END) AS inviati_assistenza,
        ROUND(AVG(l.durata_secondi)) AS durata_media_secondi
      FROM diagnostics_log l
      JOIN devices d ON d.id = l.device_id
      WHERE ${deviceFilter}
    `
    )
    .get(...filterParams);

  const totale = Number(summary.totale_interventi) || 0;
  const risolti = Number(summary.risolti_senza_assistenza) || 0;
  const assistenza = Number(summary.inviati_assistenza) || 0;
  const durataMedia = Number(summary.durata_media_secondi) || 0;

  // 2. Tasso di successo reale per tipo di fonte (Datasheet / Esperto / Community)
  const sourceStatsRows = db
    .prepare(
      `
      SELECT
        s.origine,
        SUM(s.success_count) AS total_success,
        SUM(s.fail_count) AS total_fail,
        COUNT(*) AS solutions_count
      FROM solutions s
      JOIN devices d ON d.id = s.device_id
      WHERE ${deviceFilter} AND s.stato_validazione = 'approvata' AND s.livello_rischio != 'alto_assistenza'
      GROUP BY s.origine
    `
    )
    .all(...filterParams);

  const sourceLabels = {
    ufficiale_datasheet: 'Ufficiale (Datasheet)',
    esperto: 'Validata da Esperto',
    community: 'Community',
  };

  const successBySource = ['ufficiale_datasheet', 'esperto', 'community'].map((origine) => {
    const row = sourceStatsRows.find((r) => r.origine === origine);
    const sCount = Number(row?.total_success) || 0;
    const fCount = Number(row?.total_fail) || 0;
    const total = sCount + fCount;
    return {
      origine,
      label: sourceLabels[origine],
      success_count: sCount,
      fail_count: fCount,
      solutions_count: Number(row?.solutions_count) || 0,
      tasso_successo: total > 0 ? Math.round((sCount / total) * 100) : null,
    };
  });

  // 3. Dispositivi con più segnalazioni (per grafico Recharts)
  const topDevices = db
    .prepare(
      `
      SELECT
        d.id,
        d.nome,
        d.modello,
        COUNT(l.id) AS segnalazioni,
        SUM(CASE WHEN l.esito = 'risolto' THEN 1 ELSE 0 END) AS risolti,
        SUM(CASE WHEN l.esito = 'inviato_assistenza' THEN 1 ELSE 0 END) AS assistenza,
        SUM(CASE WHEN l.esito = 'non_risolto' THEN 1 ELSE 0 END) AS non_risolti
      FROM devices d
      LEFT JOIN diagnostics_log l ON l.device_id = d.id
      WHERE ${deviceFilter}
      GROUP BY d.id
      ORDER BY segnalazioni DESC, d.id ASC
    `
    )
    .all(...filterParams);

  // 4. Storico ultimi interventi (in ambito domestico anonimizza i nomi altrui per privacy!)
  const rawLogs = db
    .prepare(
      `
      SELECT
        l.*,
        d.nome AS device_nome,
        d.modello AS device_modello,
        u.nome AS user_nome,
        u.ruolo AS user_ruolo,
        s.titolo_breve AS solution_titolo,
        s.origine AS solution_origine
      FROM diagnostics_log l
      JOIN devices d ON d.id = l.device_id
      LEFT JOIN users u ON u.id = l.user_id
      LEFT JOIN solutions s ON s.id = l.solution_id
      WHERE ${deviceFilter}
      ORDER BY l.timestamp DESC, l.id DESC
      LIMIT 25
    `
    )
    .all(...filterParams);

  const recentLogs = rawLogs.map((log) => {
    if (!isCorporate && req.user?.ruolo !== 'admin') {
      const isMine = req.user && log.user_id === req.user.id;
      return {
        ...log,
        user_nome: isMine ? `${req.user.nome} (Tu)` : 'Utente Casa (anonimo)',
      };
    }
    return log;
  });

  res.json({
    ambito: isCorporate ? 'aziendale' : 'domestico',
    organization_id: isCorporate ? effectiveOrg : null,
    kpi: {
      totale_interventi: totale,
      risolti_senza_assistenza: risolti,
      tasso_risoluzione_autonoma: totale > 0 ? Math.round((risolti / totale) * 100) : 0,
      inviati_assistenza: assistenza,
      durata_media_secondi: durataMedia,
    },
    success_by_source: successBySource,
    top_devices: topDevices,
    recent_logs: recentLogs,
  });
});

/**
 * DELETE /api/dashboard/logs/:logId — RISERVATO SOLO AD ADMIN
 * Consente all'Admin di ripulire/eliminare singoli record dallo storico diagnostico.
 */
router.delete('/logs/:logId', requireRole('admin'), (req, res) => {
  const logId = Number(req.params.logId);
  const existing = db.prepare('SELECT id FROM diagnostics_log WHERE id = ?').get(logId);
  if (!existing) {
    return res.status(404).json({ error: 'Record storico non trovato.' });
  }
  db.prepare('DELETE FROM diagnostics_log WHERE id = ?').run(logId);
  res.json({ ok: true, deleted_id: logId });
});

module.exports = router;
