# TechMate — Fabbricando 2027

> **Assistente intelligente e memoria condivisa per la diagnosi guidata, dalla casa all'industria**  
> Progetto del team **ITS Academy Smart Automation di Udine** — Concorso Nazionale **Fabbricando 2027**.

👉 **Apri la Web App Live**: https://hamzaabdelrazek.github.io/techmate/

---

## Cos'è TechMate

TechMate è una piattaforma web **mobile-first** che unisce un motore di diagnosi deterministico locale, controllo di sicurezza anti-rischio e memoria tecnica condivisa in due ambienti completamente isolati:

- **TechMate Casa (`domestico`)**: gli utenti scelgono i propri elettrodomestici dal catalogo certificato, consultano i manuali ufficiali (*"Come si usa?"*), eseguono diagnosi guidate ordinate per **Trust Score** e condividono soluzioni verificate con la community.
- **TechMate Azienda (`operatore` / `esperto`)**: ambiente isolato per `organization_id` con scansione QR a bordo macchina, allarmi live da sensori/PLC, flusso di validazione *Operatore → Esperto* e Dashboard Impatto.
- **Area Admin (`/admin`)**: riservata agli amministratori autenticati per la gestione del catalogo dispositivi, dei datasheet ufficiali, dei QR Code e della documentazione tecnica riservata (`/admin/guida`).

---

## Avvio in Locale

Prerequisiti: **Node.js 18+ LTS** (`npm`).

```bash
# 1. Installa le dipendenze (root, server, client)
npm run install:all

# 2. Avvia Backend (porta 3001) e Frontend (porta 5173)
npm run dev

# 3. Esegui la suite di test End-to-End
npm test
```

- **Web App locale**: `http://localhost:5173`
- **API locale**: `http://localhost:3001/api/health`

> 🔒 La documentazione tecnica completa (integrazione IoT/PLC, snippet ESP32/Arduino, variabili d'ambiente AI e gestione ruoli) è consultabile esclusivamente dagli amministratori all'interno della piattaforma su `/admin/guida` dopo il login.
