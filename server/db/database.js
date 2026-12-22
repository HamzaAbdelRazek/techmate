const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Cartelle locali per database SQLite e file statici (PDF datasheet + QR PNG)
const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const DATASHEETS_DIR = path.join(UPLOADS_DIR, 'datasheets');
const QRCODES_DIR = path.join(UPLOADS_DIR, 'qrcodes');

for (const dir of [DATA_DIR, UPLOADS_DIR, DATASHEETS_DIR, QRCODES_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'techmate.db');
const db = new Database(DB_PATH);

// Attiva WAL per migliori prestazioni in concorrenza e vincoli di integrità referenziale
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/**
 * Inizializza le tabelle del dominio TechMate:
 * - 5 tabelle core (users con login + ruolo admin, devices, datasheets, solutions, diagnostics_log)
 * - user_devices: associazione dei dispositivi del catalogo scelti dall'utente domestico
 * - sensor_alerts: telemetria real-time IoT/PLC (POST /api/alert)
 */
function initDatabase() {
  db.exec(`
    -- 1. Utenti (domestico, operatore, esperto, admin) con password hashata
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT '',
      ruolo TEXT NOT NULL CHECK (ruolo IN ('domestico', 'operatore', 'esperto', 'admin')),
      organization_id TEXT
    );

    -- 2. Dispositivi e macchinari (catalogo domestico gestito da Admin + macchinari aziendali isolati)
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      marca TEXT NOT NULL,
      modello TEXT NOT NULL,
      categoria TEXT NOT NULL,
      ambito TEXT NOT NULL CHECK (ambito IN ('domestico', 'aziendale')),
      organization_id TEXT,
      qr_code_path TEXT,
      stato_corrente TEXT NOT NULL DEFAULT 'ok' CHECK (stato_corrente IN ('ok', 'pre_allarme', 'allarme'))
    );

    -- Associazione dispositivi scelti dall'utente domestico dal catalogo ufficiale
    CREATE TABLE IF NOT EXISTS user_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      device_id INTEGER NOT NULL,
      nickname TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(user_id, device_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
    );

    -- 3. Datasheet tecnici e testo estratto dai PDF (caricabili solo da Admin o Esperto aziendale)
    CREATE TABLE IF NOT EXISTS datasheets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL,
      titolo_documento TEXT NOT NULL,
      file_pdf_url TEXT,
      testo_estratto TEXT NOT NULL DEFAULT '',
      data_caricamento TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
    );

    -- 4. Memoria condivisa e procedure di risoluzione (Datasheet / Esperto / Community)
    CREATE TABLE IF NOT EXISTS solutions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL,
      sintomo_o_codice_errore TEXT NOT NULL,
      titolo_breve TEXT NOT NULL,
      descrizione_passi TEXT NOT NULL,
      livello_rischio TEXT NOT NULL CHECK (livello_rischio IN ('basso', 'medio', 'alto_assistenza')),
      origine TEXT NOT NULL CHECK (origine IN ('ufficiale_datasheet', 'esperto', 'community')),
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      validata_da_esperto INTEGER NOT NULL DEFAULT 0,
      stato_validazione TEXT NOT NULL DEFAULT 'approvata' CHECK (stato_validazione IN ('in_attesa', 'approvata', 'rifiutata')),
      autore_nome TEXT NOT NULL DEFAULT 'TechMate',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
    );

    -- 5. Storico diagnosi e feedback loop ("Ha funzionato?")
    CREATE TABLE IF NOT EXISTS diagnostics_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL,
      user_id INTEGER,
      solution_id INTEGER,
      sintomo_segnalato TEXT NOT NULL,
      esito TEXT NOT NULL CHECK (esito IN ('risolto', 'non_risolto', 'inviato_assistenza')),
      note_utente TEXT DEFAULT '',
      durata_secondi INTEGER NOT NULL DEFAULT 0,
      timestamp TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (solution_id) REFERENCES solutions(id) ON DELETE SET NULL
    );

    -- Tabella tecnica di supporto per gli allarmi IoT / PLC (POST /api/alert)
    CREATE TABLE IF NOT EXISTS sensor_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL,
      codice_errore TEXT NOT NULL,
      valore_sensore TEXT DEFAULT '',
      messaggio TEXT NOT NULL,
      livello TEXT NOT NULL DEFAULT 'allarme' CHECK (livello IN ('pre_allarme', 'allarme')),
      attivo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
    );

    -- Posta / messaggistica interna tra utenti TechMate
    CREATE TABLE IF NOT EXISTS internal_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      recipient_id INTEGER NOT NULL,
      oggetto TEXT NOT NULL,
      corpo TEXT NOT NULL,
      device_id INTEGER,
      letto INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_devices_ambito_org ON devices(ambito, organization_id);
    CREATE INDEX IF NOT EXISTS idx_user_devices_user ON user_devices(user_id);
    CREATE INDEX IF NOT EXISTS idx_datasheets_device ON datasheets(device_id);
    CREATE INDEX IF NOT EXISTS idx_solutions_device ON solutions(device_id);
    CREATE INDEX IF NOT EXISTS idx_diagnostics_device ON diagnostics_log(device_id);
    CREATE INDEX IF NOT EXISTS idx_alerts_device_active ON sensor_alerts(device_id, attivo);
    CREATE INDEX IF NOT EXISTS idx_messages_recipient ON internal_messages(recipient_id, letto);
    CREATE INDEX IF NOT EXISTS idx_messages_sender ON internal_messages(sender_id);
  `);

  // Migrazione sicura per database esistenti senza colonna nickname su user_devices
  const udColumns = db.prepare('PRAGMA table_info(user_devices)').all();
  if (!udColumns.some((col) => col.name === 'nickname')) {
    db.exec("ALTER TABLE user_devices ADD COLUMN nickname TEXT NOT NULL DEFAULT ''");
  }
}

module.exports = {
  db,
  initDatabase,
  DATA_DIR,
  UPLOADS_DIR,
  DATASHEETS_DIR,
  QRCODES_DIR,
};
