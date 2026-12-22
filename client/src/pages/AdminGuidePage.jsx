import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Lock,
  ShieldCheck,
  Terminal,
  Cpu,
  Bot,
  Copy,
  Check,
  ArrowLeft,
  BookOpen,
  Layers,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const POWERSHELL_SNIPPET = `Invoke-RestMethod -Uri "http://localhost:3001/api/alert" \`
  -Method Post \`
  -ContentType "application/json" \`
  -Body '{"device_id": 4, "codice_errore": "E-TEMP-01", "valore_sensore": "84°C", "messaggio": "Sovratemperatura circuito raffreddamento"}'`;

const CURL_SNIPPET = `curl -X POST http://localhost:3001/api/alert \\
  -H "Content-Type: application/json" \\
  -d '{"device_id": 4, "codice_errore": "E-TEMP-01", "valore_sensore": "84°C", "messaggio": "Sovratemperatura circuito raffreddamento"}'`;

const ESP32_SNIPPET = `#include <WiFi.h>
#include <HTTPClient.h>

void inviaAllarmeTechMate(float temperatura) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin("http://<IP-LOCALE-PC>:3001/api/alert");
  http.addHeader("Content-Type", "application/json");
  // Se abilitato in .env: http.addHeader("X-API-Key", "la_tua_chiave_iot");

  String payload = "{\\"device_id\\":4,\\"codice_errore\\":\\"E-TEMP-01\\",\\"valore_sensore\\":\\""
                 + String(temperatura, 1) + "°C\\",\\"messaggio\\":\\"Sovratemperatura circuito raffreddamento\\"}";

  int httpCode = http.POST(payload);
  Serial.printf("TechMate /api/alert -> HTTP %d\\n", httpCode);
  http.end();
}`;

const LOCAL_INSTALL_SNIPPET = `# 1. Installa tutte le dipendenze (root, server, client)
npm run install:all

# 2. (Opzionale) Copia il file delle variabili d'ambiente
copy .env.example .env

# 3. Avvia insieme Backend Express (porta 3001) e Frontend Vite (porta 5173)
npm run dev

# 4. Esegui la suite automatica di test End-to-End (RBAC, sicurezza, QR, IoT/SSE)
npm test`;

function CodeBlock({ title, code, id, copiedId, onCopy }) {
  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-900 text-slate-100">
      <div className="px-3.5 py-2 bg-slate-800 border-b border-slate-700 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-300">{title}</span>
        <button
          type="button"
          onClick={() => onCopy(id, code)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white"
        >
          {copiedId === id ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" /> Copiato
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" /> Copia
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">{code}</pre>
    </div>
  );
}

export default function AdminGuidePage() {
  const { isAdmin } = useApp();
  const [copiedId, setCopiedId] = useState('');

  async function handleCopy(id, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // Fallback silenzioso
    }
  }

  // Pagina strettamente protetta: visibile SOLO dopo login con ruolo Admin
  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-violet-50 text-violet-700 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Documentazione Tecnica riservata all&apos;Admin
        </h1>
        <p className="text-sm text-slate-600">
          Questa pagina (architettura ruoli, configurazione locale, endpoint IoT/PLC, codice ESP32 e
          integrazione AI) è accessibile esclusivamente dopo aver effettuato il login come{' '}
          <strong>Amministratore</strong>.
        </p>
        <div className="pt-1">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm shadow-sm"
          >
            <ShieldCheck className="w-4 h-4" />
            Accedi come Admin
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-slate-900 to-violet-900 text-white rounded-2xl p-6 shadow-sm space-y-3">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-200 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Torna al Pannello Admin
        </Link>
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-full">
            <BookOpen className="w-3.5 h-3.5" />
            Area Riservata Admin • Fabbricando 2027
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">
            TechMate — Documentazione Tecnica, API &amp; IoT
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            ITS Academy Smart Automation di Udine — Guida riservata agli amministratori per avvio
            locale, test end-to-end, integrazione PLC/ESP32 e configurazione AI.
          </p>
        </div>
      </div>

      {/* Panoramica & Ruoli */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-xs">
        <h2 className="font-extrabold text-lg text-slate-900 flex items-center gap-2">
          <Layers className="w-5 h-5 text-violet-600" />
          Panoramica &amp; Architettura Ruoli (RBAC)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          <div className="p-4 rounded-xl bg-violet-50/70 border border-violet-200 space-y-1">
            <p className="font-bold text-violet-900">1. Admin Piattaforma</p>
            <p className="text-xs text-slate-700 leading-relaxed">
              Unico ruolo autorizzato ad aggiungere, modificare ed eliminare dispositivi nel catalogo,
              caricare PDF datasheet ufficiali, rigenerare QR Code LAN e moderare la Community.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
            <p className="font-bold text-emerald-900">2. TechMate Casa (Domestico)</p>
            <p className="text-xs text-slate-700 leading-relaxed">
              Sceglie i propri elettrodomestici dal Catalogo Ufficiale, assegna stanza/nickname,
              consulta datasheet in sola lettura e condivide soluzioni Community filtrate.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
            <p className="font-bold text-blue-900">3. TechMate Azienda</p>
            <p className="text-xs text-slate-700 leading-relaxed">
              Dati isolati per <code>organization_id</code>, flusso Operatore → Esperto, upload
              datasheet aziendali e allarmi live via <code>POST /api/alert</code> + SSE.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                <th className="py-2.5 px-3">Ruolo</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Password Demo</th>
                <th className="py-2.5 px-3">Area</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              <tr>
                <td className="py-2.5 px-3 font-sans font-bold text-violet-800">Admin Piattaforma</td>
                <td className="py-2.5 px-3">admin@techmate.it</td>
                <td className="py-2.5 px-3">admin123</td>
                <td className="py-2.5 px-3 font-sans">/admin, /admin/guida</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-sans font-bold text-emerald-800">Utente Domestico</td>
                <td className="py-2.5 px-3">marco.bianchi@casa.local</td>
                <td className="py-2.5 px-3">casa123</td>
                <td className="py-2.5 px-3 font-sans">/dispositivi (Casa + Catalogo)</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-sans font-bold text-blue-800">Operatore Aziendale</td>
                <td className="py-2.5 px-3">luca.ferri@officinafvg.demo</td>
                <td className="py-2.5 px-3">operatore123</td>
                <td className="py-2.5 px-3 font-sans">/dispositivi (Azienda + PLC)</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-sans font-bold text-indigo-800">Esperto Aziendale</td>
                <td className="py-2.5 px-3">elena.deluca@officinafvg.demo</td>
                <td className="py-2.5 px-3">esperto123</td>
                <td className="py-2.5 px-3 font-sans">/esperto</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Installazione e Avvio Locale */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3 shadow-xs">
        <h2 className="font-extrabold text-lg text-slate-900 flex items-center gap-2">
          <Terminal className="w-5 h-5 text-slate-700" />
          Installazione, Avvio Locale e Suite Test
        </h2>
        <p className="text-sm text-slate-600">
          Al primo avvio il backend crea automaticamente SQLite (<code>server/data/techmate.db</code>),
          popola gli 8 dispositivi seed (6 Catalogo Casa + 2 Azienda con Pompa C-01 su{' '}
          <code>id=4</code>), datasheet, soluzioni, 8 log storici e QR Code PNG.
        </p>
        <CodeBlock
          title="Comandi terminale (dalla root techmate/)"
          code={LOCAL_INSTALL_SNIPPET}
          id="install"
          copiedId={copiedId}
          onCopy={handleCopy}
        />
      </section>

      {/* Test Live Endpoint IoT / PLC */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-xs">
        <h2 className="font-extrabold text-lg text-slate-900 flex items-center gap-2">
          <Cpu className="w-5 h-5 text-amber-600" />
          Integrazione Smart Automation — Endpoint <code>POST /api/alert</code>
        </h2>
        <p className="text-sm text-slate-600">
          Invia un payload JSON da terminale, PLC o ESP32/Arduino per far apparire l&apos;allarme
          live in modalità Azienda (se imposti <code>IOT_API_KEY</code> in <code>.env</code>,
          aggiungi l&apos;header <code>X-API-Key</code>).
        </p>
        <CodeBlock
          title="Windows PowerShell"
          code={POWERSHELL_SNIPPET}
          id="ps"
          copiedId={copiedId}
          onCopy={handleCopy}
        />
        <CodeBlock
          title="curl (Linux / macOS / Git Bash)"
          code={CURL_SNIPPET}
          id="curl"
          copiedId={copiedId}
          onCopy={handleCopy}
        />
        <CodeBlock
          title="Snippet ESP32 / Arduino (Wi-Fi + HTTPClient)"
          code={ESP32_SNIPPET}
          id="esp32"
          copiedId={copiedId}
          onCopy={handleCopy}
        />
      </section>

      {/* Predisposizione AI */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-2 shadow-xs">
        <h2 className="font-extrabold text-lg text-slate-900 flex items-center gap-2">
          <Bot className="w-5 h-5 text-emerald-600" />
          Predisposizione Futura Integrazione AI / LLM
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Il modulo <code>server/services/aiService.js</code> legge opzionalmente{' '}
          <code>AI_PROVIDER</code>, <code>AI_API_KEY</code> e <code>AI_MODEL</code> da{' '}
          <code>.env</code> (mai hardcoded nel codice). Anche con un LLM esterno collegato,{' '}
          <code>server/services/safetyFilter.js</code> rimane sempre la barriera deterministica
          prioritaria per bloccare i casi <code>alto_assistenza</code>.
        </p>
      </section>
    </div>
  );
}
