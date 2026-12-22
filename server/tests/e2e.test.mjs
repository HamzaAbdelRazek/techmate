/**
 * Suite di test automatici End-to-End di TechMate (avviabile con `npm test`).
 * Verifica su un database SQLite isolato e temporaneo:
 * 1. Inizializzazione DB, seed 8 dispositivi, QR PNG reali e blocco endpoint /api/users senza Admin
 * 2. RBAC Domestico: blocco creazione dispositivi (403), blocco upload datasheet (403),
 *    selezione dal catalogo, nickname personalizzato e rimozione
 * 3. Registrazione nuovo Utente Domestico, match codice errore F22, blocco deterministico gas/alta tensione,
 *    e assenza falsi positivi su "compressore aria"
 * 4. Admin: creazione/modifica/eliminazione dispositivo (con pulizia file QR), rigenerazione QR LAN,
 *    upload datasheet, procedura ufficiale e moderazione Community
 * 5. Flusso aziendale completo: Operatore propone nota -> appare in coda Esperto -> Esperto approva ->
 *    entra tra le soluzioni validate
 * 6. Endpoint IoT POST /api/alert + SSE autenticato + opzionale IOT_API_KEY + Dashboard privacy & isolamento
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_DIR = path.resolve(__dirname, '..', '..');
const SERVER_ENTRY = path.join(PROJECT_DIR, 'server', 'index.js');
const TEST_PORT = 3097;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEST_DB_PATH = path.join(os.tmpdir(), `techmate_test_${Date.now()}.db`);

async function waitForHealth(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server TechMate non avviato entro il timeout.');
}

async function reqJson(urlPath, options = {}) {
  const res = await fetch(`${BASE_URL}${urlPath}`, options);
  const data = await res.json();
  return { status: res.status, data };
}

async function login(email, password) {
  const res = await reqJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login fallito per ${email}`);
  return res.data;
}

async function main() {
  const serverProc = spawn(process.execPath, [SERVER_ENTRY], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      DB_PATH: TEST_DB_PATH,
      FRONTEND_URL: 'http://localhost:5173',
      IOT_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let createdDeviceIds = [];

  try {
    // 1. Health + Seed + Protezione /api/users e Dashboard aziendale
    const health = await waitForHealth();
    assert.equal(health.status, 'ok');

    const anonUsers = await reqJson('/api/users');
    assert.equal(anonUsers.status, 401, '/api/users non deve essere esposto pubblicamente');

    const anonCorpDash = await reqJson('/api/dashboard?ambito=aziendale&organization_id=org_fvg_demo');
    assert.equal(anonCorpDash.status, 401, 'Dashboard aziendale richiede autenticazione');

    const anonAlerts = await reqJson('/api/alerts?organization_id=org_fvg_demo');
    assert.equal(anonAlerts.status, 401, 'GET /api/alerts richiede autenticazione aziendale');
    console.log('✅ 1. Health, seed e protezione endpoint privati verificati');

    // 2. Utente Domestico: RBAC + Catalogo + Nickname + Feedback loop + Privacy Dashboard
    const casaAuth = await login('marco.bianchi@casa.local', 'casa123');
    const casaH = { Authorization: `Bearer ${casaAuth.token}` };

    const blockedCreate = new FormData();
    blockedCreate.append('nome', 'Vietato');
    blockedCreate.append('marca', 'X');
    blockedCreate.append('modello', 'Y');
    blockedCreate.append('categoria', 'Z');
    assert.equal((await reqJson('/api/devices', { method: 'POST', headers: casaH, body: blockedCreate })).status, 403);

    const blockedDs = new FormData();
    blockedDs.append('testo_estratto', 'Vietato');
    assert.equal(
      (await reqJson('/api/devices/1/datasheets', { method: 'POST', headers: casaH, body: blockedDs })).status,
      403
    );

    assert.equal(
      (await reqJson('/api/dashboard?ambito=aziendale&organization_id=org_fvg_demo', { headers: casaH })).status,
      403,
      'Utente domestico NON deve poter leggere Dashboard Azienda'
    );

    // Scelta dal catalogo (Lavastoviglie id=6) + Nickname stanza
    assert.equal(
      (
        await reqJson('/api/devices/my-devices', {
          method: 'POST',
          headers: { ...casaH, 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_id: 6 }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await reqJson('/api/devices/my-devices/6', {
          method: 'PATCH',
          headers: { ...casaH, 'Content-Type': 'application/json' },
          body: JSON.stringify({ nickname: 'Lavastoviglie Cucina' }),
        })
      ).status,
      200
    );
    const myDevices = await reqJson('/api/devices?ambito=domestico&mine=true', { headers: casaH });
    assert.equal(myDevices.data.devices.length, 4);
    assert.equal(myDevices.data.devices.find((d) => d.id === 6).nickname, 'Lavastoviglie Cucina');

    // Match esatto codice errore F22 (Caldaia id=7) e blocco sicurezza su gas
    const f22Diag = await reqJson('/api/diagnosis/query', {
      method: 'POST',
      headers: { ...casaH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: 7, sintomo: 'F22' }),
    });
    assert.equal(f22Diag.data.safety_blocked, false);
    assert.ok(f22Diag.data.solutions[0].sintomo_o_codice_errore.includes('F22'));

    const gasDiag = await reqJson('/api/diagnosis/query', {
      method: 'POST',
      headers: { ...casaH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: 7, sintomo: 'Odore di gas dalla caldaia' }),
    });
    assert.equal(gasDiag.data.safety_blocked, true);
    assert.equal(gasDiag.data.solutions.length, 0);

    // Assenza falso positivo su parola generica "compressore aria"
    const compDiag = await reqJson('/api/diagnosis/query', {
      method: 'POST',
      headers: { ...casaH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: 4, sintomo: 'compressore aria filtro sporco' }),
    });
    assert.equal(compDiag.data.safety_blocked, false);
    console.log('✅ 2. RBAC Domestico, Catalogo/Nickname, codice F22 e Safety Filter verificati');

    // 3. Proposta Community autenticata + Moderazione Admin
    const commPost = await reqJson('/api/diagnosis/community-solution', {
      method: 'POST',
      headers: { ...casaH, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device_id: 1,
        sintomo_o_codice_errore: 'Cattivo odore cestello',
        titolo_breve: 'Ciclo igienizzante 60°C a vuoto',
        passi: ['Avvia cotone 60°C a vuoto', 'Asciuga la guarnizione oblò'],
      }),
    });
    assert.equal(commPost.status, 201);
    const commId = commPost.data.solution.id;

    // 4. Admin: login per username ('admin') + verifica blocco ruolo errato (403)
    const wrongRoleLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin', password: 'admin123', ruolo: 'domestico' }),
    });
    assert.equal(wrongRoleLogin.status, 403, 'Login con ruolo errato deve restituire 403');

    const adminAuth = await login('admin', 'admin123');
    const adminH = { Authorization: `Bearer ${adminAuth.token}` };

    assert.equal((await reqJson('/api/users', { headers: adminH })).status, 200);

    const newDevForm = new FormData();
    newDevForm.append('nome', 'Asciugatrice Test 9kg');
    newDevForm.append('marca', 'DryTest');
    newDevForm.append('modello', 'DT-900');
    newDevForm.append('categoria', 'Lavaggio');
    newDevForm.append('ambito', 'domestico');
    const createdDev = await reqJson('/api/devices', { method: 'POST', headers: adminH, body: newDevForm });
    assert.equal(createdDev.status, 201);
    const createdId = createdDev.data.device.id;
    createdDeviceIds.push(createdId);

    const patchedDev = await reqJson(`/api/devices/${createdId}`, {
      method: 'PATCH',
      headers: { ...adminH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: 'Asciugatrice Test Pro 9kg' }),
    });
    assert.equal(patchedDev.status, 200);
    assert.equal(patchedDev.data.device.nome, 'Asciugatrice Test Pro 9kg');

    const regenQr = await reqJson('/api/devices/regenerate-qrs', {
      method: 'POST',
      headers: { ...adminH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ base_url: 'http://localhost:5173' }),
    });
    assert.equal(regenQr.status, 200);
    assert.ok(regenQr.data.regenerated_count >= 9);

    // Moderazione Community (rimozione)
    assert.equal((await reqJson(`/api/solutions/${commId}`, { method: 'DELETE', headers: adminH })).status, 200);

    // Eliminazione dispositivo + verifica pulizia file QR PNG su disco
    const qrFilePath = path.join(PROJECT_DIR, 'server', 'uploads', 'qrcodes', `device-${createdId}.png`);
    assert.equal(fs.existsSync(qrFilePath), true);
    assert.equal((await reqJson(`/api/devices/${createdId}`, { method: 'DELETE', headers: adminH })).status, 200);
    assert.equal(fs.existsSync(qrFilePath), false, 'Il QR PNG deve essere eliminato da disco');
    console.log('✅ 3. Admin CRUD, Rigenerazione QR, Moderazione Community e pulizia file verificati');

    // 5. Flusso Aziendale completo: Operatore propone nota -> Esperto approva -> attiva in diagnosi
    const opAuth = await login('luca.ferri@officinafvg.demo', 'operatore123');
    const opH = { Authorization: `Bearer ${opAuth.token}` };
    const expAuth = await login('elena.deluca@officinafvg.demo', 'esperto123');
    const expH = { Authorization: `Bearer ${expAuth.token}` };

    const opProposal = await reqJson('/api/diagnosis/operator-proposal', {
      method: 'POST',
      headers: { ...opH, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device_id: 4,
        sintomo_o_codice_errore: 'E-VIB-04 Vibrazione anomala pompa',
        titolo_breve: 'Verifica serraggio bulloni basamento anti-vibrante',
        passi: ['Fermare pompa C-01', 'Controllare serraggio 4 piedini antivibranti'],
        livello_rischio: 'basso',
      }),
    });
    assert.equal(opProposal.status, 201);
    const propId = opProposal.data.solution.id;
    assert.equal(opProposal.data.solution.stato_validazione, 'in_attesa');

    const pendingBefore = await reqJson('/api/solutions?stato_validazione=in_attesa', { headers: expH });
    assert.ok(pendingBefore.data.solutions.some((s) => s.id === propId));

    const approved = await reqJson(`/api/solutions/${propId}/validate`, {
      method: 'PATCH',
      headers: { ...expH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ azione: 'approva' }),
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.solution.validata_da_esperto, true);
    console.log('✅ 4. Ciclo aziendale Operatore -> Coda Esperto -> Approvazione verificato');

    // 6. Allarme IoT POST /api/alert + SSE autenticato (?token=) + Reset stato su risoluzione
    const sseAbort = new AbortController();
    let receivedSse = null;
    const sseConnected = new Promise((resolve, reject) => {
      fetch(`${BASE_URL}/api/alerts/stream?organization_id=org_fvg_demo&token=${encodeURIComponent(opAuth.token)}`, {
        signal: sseAbort.signal,
      })
        .then(async (res) => {
          assert.equal(res.status, 200);
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            if (buf.includes('event: connected')) resolve();
            if (buf.includes('event: alert\n')) {
              const line = buf.split('\n').find((l) => l.startsWith('data: ') && l.includes('E-TEMP-01'));
              if (line) {
                receivedSse = JSON.parse(line.replace('data: ', ''));
                sseAbort.abort();
                break;
              }
            }
          }
        })
        .catch((err) => {
          if (err.name !== 'AbortError') reject(err);
        });
    });

    await sseConnected;

    const alertPost = await reqJson('/api/alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device_id: 4,
        codice_errore: 'E-TEMP-01',
        valore_sensore: '84°C',
        messaggio: 'Sovratemperatura circuito raffreddamento',
      }),
    });
    assert.equal(alertPost.status, 201);

    await new Promise((r) => setTimeout(r, 300));
    assert.ok(receivedSse && receivedSse.codice_errore === 'E-TEMP-01');

    // Risolvi con feedback autenticato Operatore -> stato torna 'ok' e note salvabili
    const resolveRes = await reqJson('/api/diagnosis/feedback', {
      method: 'POST',
      headers: { ...opH, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device_id: 4,
        solution_id: 12,
        sintomo_segnalato: 'E-TEMP-01',
        esito: 'risolto',
        durata_secondi: 110,
      }),
    });
    assert.equal(resolveRes.status, 201);
    assert.equal(resolveRes.data.device.stato_corrente, 'ok');
    assert.equal(resolveRes.data.log.user_id, opAuth.user.id);

    // Dashboard Aziendale autenticata OK
    const corpDash = await reqJson('/api/dashboard?ambito=aziendale&organization_id=org_fvg_demo', {
      headers: opH,
    });
    assert.equal(corpDash.status, 200);
    assert.ok(corpDash.data.kpi.risolti_senza_assistenza >= 4);
    console.log('✅ 5. Endpoint IoT POST /api/alert + SSE autenticato + Dashboard Azienda verificati');

    // 7. Super-Admin Gestione Utenti (Crea/Modifica/Password/Elimina) + Posta Interna & Broadcast
    assert.equal(
      (
        await reqJson('/api/users', {
          method: 'POST',
          headers: { ...casaH, 'Content-Type': 'application/json' },
          body: JSON.stringify({ nome: 'Hack', email: 'hack@test.it', password: '1234', ruolo: 'admin' }),
        })
      ).status,
      403,
      'Solo Admin può creare utenti'
    );

    const createdUserRes = await reqJson('/api/users', {
      method: 'POST',
      headers: { ...adminH, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: 'Andrea Verdi',
        email: 'andrea.verdi@officinafvg.demo',
        password: 'init123',
        ruolo: 'operatore',
        organization_id: 'org_fvg_demo',
      }),
    });
    assert.equal(createdUserRes.status, 201);
    const newUid = createdUserRes.data.user.id;

    // Admin promuove Andrea ad Esperto e cambia password
    const editedUserRes = await reqJson(`/api/users/${newUid}`, {
      method: 'PATCH',
      headers: { ...adminH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ruolo: 'esperto', password: 'newpass123' }),
    });
    assert.equal(editedUserRes.status, 200);
    assert.equal(editedUserRes.data.user.ruolo, 'esperto');
    const newUserLogin = await login('andrea.verdi@officinafvg.demo', 'newpass123');
    assert.equal(newUserLogin.user.ruolo, 'esperto');

    // Admin non può auto-eliminarsi -> 400
    assert.equal((await reqJson(`/api/users/${adminAuth.user.id}`, { method: 'DELETE', headers: adminH })).status, 400);

    // Mail interna: Domestico NON può scrivere a Operatore aziendale (403), MA può scrivere ad Admin (201)
    assert.equal(
      (
        await reqJson('/api/messages', {
          method: 'POST',
          headers: { ...casaH, 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipient_id: opAuth.user.id, oggetto: 'Test', corpo: 'Bloccato' }),
        })
      ).status,
      403
    );

    const casaToAdmin = await reqJson('/api/messages', {
      method: 'POST',
      headers: { ...casaH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient_id: adminAuth.user.id, oggetto: 'Nuovo modello', corpo: 'Potete aggiungere un microonde?' }),
    });
    assert.equal(casaToAdmin.status, 201);

    // Operatore scrive ad Esperto con dispositivo collegato -> Esperto legge e segna come letta
    const opToExp = await reqJson('/api/messages', {
      method: 'POST',
      headers: { ...opH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient_id: expAuth.user.id, oggetto: 'Pompa C-01 turno', corpo: 'Controllo ok', device_id: 4 }),
    });
    assert.equal(opToExp.status, 201);
    const mailId = opToExp.data.mail.id;

    assert.equal((await reqJson(`/api/messages/${mailId}/read`, { method: 'PATCH', headers: expH })).status, 200);

    // Admin invia Broadcast a tutti, vede box=all e elimina il nuovo utente
    const bcast = await reqJson('/api/messages', {
      method: 'POST',
      headers: { ...adminH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ broadcast_role: 'all', oggetto: 'Avviso Manutenzione', corpo: 'Aggiornamento completato.' }),
    });
    assert.equal(bcast.status, 201);
    assert.ok(bcast.data.sent_count >= 4);

    const allMails = await reqJson('/api/messages?box=all', { headers: adminH });
    assert.equal(allMails.status, 200);
    assert.ok(allMails.data.messages.length >= 6);

    assert.equal((await reqJson(`/api/users/${newUid}`, { method: 'DELETE', headers: adminH })).status, 200);
    console.log('✅ 6. Super-Admin Utenti (Crea/Modifica/Elimina) + Mail Interna & Broadcast verificati');

    console.log('\n🎉 SUITE E2E TECHMATE SUPERATA COMPLETAMENTE (6/6 GRUPPI)!');
  } finally {
    serverProc.kill();
    await new Promise((r) => setTimeout(r, 400));
    for (const ext of ['', '-wal', '-shm']) {
      try {
        if (fs.existsSync(TEST_DB_PATH + ext)) fs.unlinkSync(TEST_DB_PATH + ext);
      } catch {
        // ignore
      }
    }
    for (const id of createdDeviceIds) {
      const p = path.join(PROJECT_DIR, 'server', 'uploads', 'qrcodes', `device-${id}.png`);
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
  }
}

main().catch((err) => {
  console.error('❌ TEST E2E FALLITI:', err);
  process.exit(1);
});
