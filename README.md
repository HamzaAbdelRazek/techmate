# TechMate — MVP Full-Stack (Fabbricando 2027)

> **Assistente intelligente e memoria condivisa per la diagnosi guidata, dalla casa all'industria**  
> Progetto del team **ITS Academy Smart Automation di Udine** — Concorso Nazionale **Fabbricando 2027**.

---

## Panoramica & Ruoli

TechMate unisce un motore di diagnosi deterministico locale con **autenticazione per ruoli (RBAC)** e isolamento dati:

1. **Admin Piattaforma (`admin`)**: unico ruolo autorizzato ad **aggiungere, modificare ed eliminare dispositivi nel catalogo** (Domestico e Aziendale), caricare i **PDF dei datasheet ufficiali**, pubblicare procedure da datasheet, rigenerare tutti i QR Code per la rete LAN e moderare le soluzioni Community (`/admin`).
2. **TechMate Casa (`domestico`)**: l'utente domestico **non** può aggiungere nuovi modelli al catalogo né caricare datasheet; sceglie i propri elettrodomestici dal **Catalogo Dispositivi Ufficiale**, assegna un'etichetta stanza/nome personalizzata (es. *"Lavatrice Lavanderia"*), consulta i datasheet in sola lettura (*"Come si usa?"*), esegue diagnosi ordinate per Trust Score e condivide soluzioni Community controllate dal filtro sicurezza.
3. **TechMate Azienda (`operatore` / `esperto`)**: dati privati isolati per `organization_id` (*Officina & Impianti FVG Demo*), QR Code stampabili per macchinario, flusso completo **Operatore propone nota dal campo → Esperto approva/rifiuta**, upload datasheet aziendali e **endpoint IoT/PLC reale (`POST /api/alert`)** con banner live SSE.

### Credenziali Demo Precaricate (Login su `/login`)

| Ruolo | Email | Password | Area |
| :--- | :--- | :--- | :--- |
| **Admin Piattaforma** | `admin@techmate.it` | `admin123` | `/admin` — Gestione catalogo, datasheet, QR LAN e moderazione |
| **Utente Domestico** | `marco.bianchi@casa.local` | `casa123` | `/dispositivi` — I Miei Dispositivi + Catalogo Casa |
| **Operatore Aziendale** | `luca.ferri@officinafvg.demo` | `operatore123` | `/dispositivi` — Macchinari Aziendali + Allarmi PLC |
| **Esperto Aziendale** | `elena.deluca@officinafvg.demo` | `esperto123` | `/esperto` — Know-how senior, Approva/Rifiuta, Datasheet |

*(Dalla pagina `/login` è anche possibile registrare nuovi account Utente Domestico.)*

---

## Installazione, Avvio Locale e Test

Dalla cartella root `techmate/`:

```bash
# 1. Installa tutte le dipendenze (root, server, client)
npm run install:all

# 2. (Opzionale) Copia il file delle variabili d'ambiente
copy .env.example .env

# 3. Avvia insieme Backend Express (porta 3001) e Frontend Vite (porta 5173)
npm run dev

# 4. Esegui la suite automatica di test End-to-End (RBAC, sicurezza, QR, IoT/SSE)
npm test
```

Al primo avvio il backend crea automaticamente il database SQLite (`server/data/techmate.db`), popola gli **8 dispositivi seed** (6 nel Catalogo Domestico — 3 già selezionati da Marco Bianchi e 3 pronti da scegliere: Lavastoviglie, Caldaia, Forno — più 2 macchinari aziendali con Pompa C-01 su `id=4`), i datasheet, le soluzioni, 8 record storici e i QR Code PNG in `server/uploads/qrcodes/`.

- **Frontend Web App**: `http://localhost:5173`
- **Backend REST API**: `http://localhost:3001/api/health`

---

## Test Live Endpoint IoT / PLC (`POST /api/alert`)

Apri TechMate in modalità **TechMate Azienda**, quindi invia un vero allarme da terminale oppure da ESP32/Arduino *(se imposti `IOT_API_KEY` in `.env`, aggiungi l'header `X-API-Key`)*:

### Da Windows PowerShell

```powershell
Invoke-RestMethod -Uri "http://localhost:3001/api/alert" `
  -Method Post `
  -ContentType "application/json" `
  -Body '{"device_id": 4, "codice_errore": "E-TEMP-01", "valore_sensore": "84°C", "messaggio": "Sovratemperatura circuito raffreddamento"}'
```

### Da `curl`

```bash
curl -X POST http://localhost:3001/api/alert \
  -H "Content-Type: application/json" \
  -d "{\"device_id\": 4, \"codice_errore\": \"E-TEMP-01\", \"valore_sensore\": \"84°C\", \"messaggio\": \"Sovratemperatura circuito raffreddamento\"}"
```

### Snippet ESP32 / Arduino

```cpp
#include <WiFi.h>
#include <HTTPClient.h>

void inviaAllarmeTechMate(float temperatura) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin("http://<IP-LOCALE-PC>:3001/api/alert");
  http.addHeader("Content-Type", "application/json");
  // Se abilitato in .env: http.addHeader("X-API-Key", "la_tua_chiave_iot");

  String payload = "{\"device_id\":4,\"codice_errore\":\"E-TEMP-01\",\"valore_sensore\":\""
                 + String(temperatura, 1) + "°C\",\"messaggio\":\"Sovratemperatura circuito raffreddamento\"}";

  int httpCode = http.POST(payload);
  Serial.printf("TechMate /api/alert -> HTTP %d\n", httpCode);
  http.end();
}
```

---

## Predisposizione Futura Integrazione AI / LLM

Il modulo `server/services/aiService.js` legge opzionalmente `AI_PROVIDER`, `AI_API_KEY` e `AI_MODEL` da `.env` (mai hardcoded). Anche con un LLM collegato, `server/services/safetyFilter.js` rimane sempre la barriera deterministica prioritaria per i casi `alto_assistenza`.
