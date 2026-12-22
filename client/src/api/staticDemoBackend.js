import QRCode from 'qrcode';

/**
 * Motore locale browser-only (attivato SOLO con VITE_STATIC_DEMO=true su GitHub Pages).
 * In sviluppo/esecuzione locale (npm run dev) il client usa sempre il vero backend Express + SQLite.
 * Replica fedelmente RBAC, catalogo domestico, filtro sicurezza deterministico, Trust Score,
 * feedback loop, Pannello Admin, Pannello Esperto, simulatore PLC, QR Code reali e Dashboard KPI.
 */

const STORAGE_DB_KEY = 'techmate_pages_db_v2';

const CRITICAL_RULES = [
  {
    category: 'Rischio Elettrico / Alta Tensione',
    terms: [
      'alta tensione', 'quadro elettrico sotto tensione', 'quadro elettrico', 'sotto tensione',
      '400v', '380v', 'folgorazione', 'scossa', 'cortocircuito', 'corto circuito',
      'arco elettrico', 'e-el-09', 'guasto elettrico', 'dispersione elettrica', 'cavi scoperti',
    ],
    reason:
      "Rilevato potenziale rischio elettrico o intervento su parti/quadri sotto tensione. L'intervento richiede personale qualificato (PES/PAV o centro assistenza autorizzato).",
  },
  {
    category: 'Gas / Circuito Refrigerante / Pressione',
    terms: [
      'fuga di gas', 'odore di gas', 'perdita gas', 'perdita di gas', 'perdita refrigerante',
      'gas refrigerante', 'circuito refrigerante', 'refrigerante', 'freon', 'guasto compressore',
      'compressore frigo', 'compressore frigorifero', 'compressore refrigerante', 'compressore bloccato',
      'compressore rotto', 'gas',
    ],
    reason:
      'Rilevato potenziale rischio legato a gas, circuito refrigerante in pressione o compressore ermetico. Vietato intervenire manualmente.',
  },
  {
    category: 'Fumo / Incendio / Guasto Hardware Critico',
    terms: [
      'fumo', 'odore di bruciato', 'bruciato', 'fiamma', 'scintille', 'incendio',
      'guasto scheda fisica', 'scheda fisica', 'scheda bruciata', 'scheda madre',
      "perdita d'acqua dal motore", 'perdita acqua dal motore', 'perdita dal motore',
      'motore bruciato', 'righe permanenti', 'pannello rotto', 'danno fisico', 'schermo crepato',
    ],
    reason:
      'Rilevato danno fisico, surriscaldamento critico o guasto interno su scheda/motore/pannello. Richiesto intervento tecnico qualificato.',
  },
];

const PASSIVE_SAFETY_STEPS = [
  'Interrompi immediatamente qualsiasi tentativo di riparazione fai-da-te e non aprire pannelli o carter.',
  "Solo se possibile in completa sicurezza, scollega l'alimentazione dall'interruttore generale o dal sezionatore di emergenza.",
  "In presenza di odore di gas, fumo o perdita di refrigerante, arieggia il locale e allontanati dall'area.",
  "Genera subito il riepilogo tecnico qui sotto per trasmettere tutti i dettagli al centro assistenza o alla manutenzione certificata.",
];

const STOP_WORDS = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'a', 'da', 'in', 'con', 'su',
  'per', 'del', 'della', 'dei', 'delle', 'al', 'alla', 'nel', 'nella', 'sul', 'sulla', 'e', 'o',
  'ma', 'se', 'che', 'non', 'si', 'ho', 'ha', 'sono', 'come', 'cosa', 'dopo', 'prima',
]);

function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesTerm(norm, rawTerm) {
  const term = normalizeText(rawTerm);
  if (!term) return false;
  if (term.length <= 4 && !term.includes(' ') && !term.includes('-')) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i').test(norm);
  }
  return norm.includes(term);
}

function inspectTextForDanger(text = '') {
  const norm = normalizeText(text);
  const matchedTerms = [];
  const categories = new Set();
  const reasons = [];
  for (const rule of CRITICAL_RULES) {
    let hit = false;
    for (const term of rule.terms) {
      if (matchesTerm(norm, term)) {
        matchedTerms.push(term);
        hit = true;
      }
    }
    if (hit) {
      categories.add(rule.category);
      reasons.push(rule.reason);
    }
  }
  return {
    isDangerous: matchedTerms.length > 0,
    matchedTerms: [...new Set(matchedTerms)],
    categories: Array.from(categories),
    reason: reasons.join(' '),
  };
}

function tokenize(text = '') {
  const tokens = normalizeText(text).match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || [];
  return [...new Set(tokens.filter((t) => t.length >= 2 && !STOP_WORDS.has(t)))];
}

function extractCodes(text = '') {
  const matches = normalizeText(text).match(/\b(?:[a-z]-[a-z0-9-]+|[a-z]\d{2,3}|err[-_]?\d+)\b/gi) || [];
  return [...new Set(matches.map((m) => m.toLowerCase()))];
}

function enrichSolution(s, score = 0) {
  const success = Number(s.success_count) || 0;
  const fail = Number(s.fail_count) || 0;
  const total = success + fail;
  const rate = total > 0 ? success / total : null;
  const pct = rate !== null ? Math.round(rate * 100) : null;

  let tier = 3;
  let badge = 'community';
  let label =
    pct !== null
      ? `Suggerita dalla Community (${pct}% successo)`
      : 'Suggerita dalla Community (nuova)';

  if (s.origine === 'ufficiale_datasheet') {
    tier = 1;
    badge = 'ufficiale_datasheet';
    label = 'Ufficiale (Datasheet)';
  } else if (s.origine === 'esperto' && s.validata_da_esperto) {
    tier = 2;
    badge = 'esperto';
    label = 'Validata da Esperto';
  }

  return {
    ...s,
    passi: Array.isArray(s.passi) ? s.passi : [],
    validata_da_esperto: Boolean(s.validata_da_esperto),
    priority_tier: tier,
    trust_badge: badge,
    trust_label: label,
    total_feedback: total,
    success_rate: rate,
    success_percent: pct,
    relevance_score: Math.round(score),
  };
}

function buildInitialDb() {
  return {
    nextIds: { users: 5, devices: 9, datasheets: 9, solutions: 24, logs: 9, alerts: 1, messages: 5 },
    qrBaseUrl:
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname.replace(/\/$/, '')}/#`
        : 'https://hamzaabdelrazek.github.io/techmate/#',
    users: [
      { id: 1, nome: 'Marco Bianchi', email: 'marco.bianchi@casa.local', password: 'casa123', ruolo: 'domestico', organization_id: null },
      { id: 2, nome: 'Luca Ferri', email: 'luca.ferri@officinafvg.demo', password: 'operatore123', ruolo: 'operatore', organization_id: 'org_fvg_demo' },
      { id: 3, nome: 'Ing. Elena De Luca', email: 'elena.deluca@officinafvg.demo', password: 'esperto123', ruolo: 'esperto', organization_id: 'org_fvg_demo' },
      { id: 4, nome: 'Amministratore TechMate', email: 'admin@techmate.it', password: 'admin123', ruolo: 'admin', organization_id: null },
    ],
    devices: [
      { id: 1, nome: 'Lavatrice AquaClean 8kg', marca: 'AquaClean', modello: 'AC-8000 Pro', categoria: 'Elettrodomestici Lavaggio', ambito: 'domestico', organization_id: null, stato_corrente: 'ok' },
      { id: 2, nome: 'Frigorifero CoolMax No-Frost', marca: 'CoolMax', modello: 'CM-380NF', categoria: 'Refrigerazione', ambito: 'domestico', organization_id: null, stato_corrente: 'ok' },
      { id: 3, nome: 'Smart TV VisionPro 55"', marca: 'VisionPro', modello: 'VP-55UHD', categoria: 'Audio & Video', ambito: 'domestico', organization_id: null, stato_corrente: 'ok' },
      { id: 4, nome: 'Circuito di Raffreddamento Industriale — Pompa C-01', marca: 'HydroTech Industrial', modello: 'HT-C01-400V', categoria: 'Impianti Termoidraulici', ambito: 'aziendale', organization_id: 'org_fvg_demo', stato_corrente: 'ok' },
      { id: 5, nome: 'Stampante 3D Laboratorio — CoreX Pro', marca: 'CoreX Lab', modello: 'CX-Pro-Dual', categoria: 'Prototipazione Rapida', ambito: 'aziendale', organization_id: 'org_fvg_demo', stato_corrente: 'ok' },
      { id: 6, nome: 'Lavastoviglie EcoDish 14 Coperti', marca: 'EcoDish', modello: 'ED-1400 Silent', categoria: 'Elettrodomestici Cucina', ambito: 'domestico', organization_id: null, stato_corrente: 'ok' },
      { id: 7, nome: 'Caldaia a Condensazione EcoHeat 24kW', marca: 'EcoHeat', modello: 'EH-24C Plus', categoria: 'Climatizzazione & Riscaldamento', ambito: 'domestico', organization_id: null, stato_corrente: 'ok' },
      { id: 8, nome: 'Forno Elettrico Ventilato ThermoChef 70L', marca: 'ThermoChef', modello: 'TC-70V Inox', categoria: 'Elettrodomestici Cucina', ambito: 'domestico', organization_id: null, stato_corrente: 'ok' },
    ],
    user_devices: [
      { user_id: 1, device_id: 1, nickname: '' },
      { user_id: 1, device_id: 2, nickname: '' },
      { user_id: 1, device_id: 3, nickname: '' },
    ],
    datasheets: [
      {
        id: 1, device_id: 1, titolo_documento: 'Manuale Tecnico & Uso — AquaClean AC-8000 Pro', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[GUIDA ALL'USO E AVVIO RAPIDO]\nCaricare fino a 8 kg per cotone. Usare Eco 40-60 per il minor consumo idrico ed elettrico.\n\n[MANUTENZIONE ORDINARIA]\nPulire il filtro di scarico in basso a destra ogni 30 lavaggi. Lasciare socchiuso l'oblò a fine ciclo.\n\n[CODICI ERRORE]\n- Errore E20 / Scarico bloccato: filtro pompa ostruito o tubo piegato.\n- Errore UE / Non centrifuga: carico sbilanciato nel cestello.",
      },
      {
        id: 2, device_id: 2, titolo_documento: 'Scheda Tecnica — CoolMax CM-380NF No-Frost', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[GUIDA ALL'USO]\nTemperatura consigliata: +4°C frigo / -18°C freezer. Modalità ECO (+5°C / -18°C). Lasciare 5 cm dal muro posteriore.\n\n[MANUTENZIONE]\nPulire le guarnizioni porte ogni 3 mesi e mantenere libere le bocchette No-Frost interne.",
      },
      {
        id: 3, device_id: 3, titolo_documento: 'Manuale Rapido — Smart TV VisionPro VP-55UHD', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[GUIDA ALL'USO]\n3 ingressi HDMI (HDMI 2 eARC), 2 USB, Wi-Fi Dual Band. Usare SOURCE/INPUT per selezionare la sorgente HDMI.\n\n[RESET]\nIn caso di schermo nero scollegare la presa per 60 secondi oppure tenere premuto Power per 8 secondi.",
      },
      {
        id: 4, device_id: 4, titolo_documento: 'Manuale Operativo — Pompa C-01 HydroTech HT-C01-400V', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[PARAMETRI NOMINALI]\nCircuito acqua-glicole 30%. T nominale 45-65°C, pre-allarme 75°C, allarme 80°C. Portata 35 L/min.\n\n[CODICI ERRORE PLC]\n- E-TEMP-01: sovratemperatura > 80°C.\n- E-FLOW-02: basso flusso < 18 L/min (filtro a Y F-01).\n- E-EL-09: anomalia quadro 400V (ALTO RISCHIO — applicare LOTO).",
      },
      {
        id: 5, device_id: 5, titolo_documento: 'Manuale Laboratorio — Stampante 3D CoreX Pro Dual', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[PROFILI MATERIALI]\nPLA: 205°C / 60°C. PETG: 235°C / 80°C. Pulire piastra PEI con IPA 99% ed eseguire Auto-Bed Leveling.\n\n[GUASTI COMUNI]\nUgello ostruito -> Cold Pull a 95°C; mancata adesione -> IPA + Z-Offset.",
      },
      {
        id: 6, device_id: 6, titolo_documento: 'Manuale Ufficiale — Lavastoviglie EcoDish ED-1400', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[GUIDA ALL'USO]\nProgramma Eco 50°C per il lavaggio quotidiano. Pulire il microfiltro cilindrico sul fondo ogni 15 lavaggi. Errore E24: scarico o microfiltro ostruito.",
      },
      {
        id: 7, device_id: 7, titolo_documento: 'Libretto Uso & Sicurezza — Caldaia EcoHeat EH-24C', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[PRESSIONE IMPIANTO]\nPressione a freddo 1,0 - 1,5 bar. Errore F22 (< 0,7 bar): aprire rubinetto blu fino a 1,2 bar e premere RESET.\n\n[SICUREZZA GAS]\nIn caso di odore di gas chiudere la valvola generale e chiamare tecnico abilitato.",
      },
      {
        id: 8, device_id: 8, titolo_documento: 'Manuale Utente — Forno ThermoChef TC-70V Inox', file_pdf_url: null, data_caricamento: '2026-12-15 09:00:00',
        testo_estratto: "[GUIDA ALL'USO]\nDopo blackout impostare l'orologio con + e - per abilitare il riscaldamento. Ventilato 180°C, Statico 200°C.",
      },
    ],
    solutions: [
      { id: 1, device_id: 1, sintomo_o_codice_errore: 'Scarico bloccato / Errore E20', titolo_breve: 'Pulizia filtro pompa di scarico e controllo tubo', passi: ['Spegni la lavatrice e posiziona un asciugamano e una bacinella sotto lo sportellino in basso a destra.', "Svuota l'acqua residua con il tubicino di emergenza.", 'Svita il filtro in senso antiorario, rimuovi monete o pelucchi e risciacqua.', 'Verifica che il tubo posteriore non sia piegato e lancia un ciclo di scarico.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 14, fail_count: 2, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet AquaClean', created_at: '2026-12-15 09:00:00' },
      { id: 2, device_id: 1, sintomo_o_codice_errore: 'Scarico bloccato / Errore E20', titolo_breve: 'Verifica sifone a muro e reset elettronico ciclo', passi: ['Controlla il raccordo del tubo di scarico al sifone a muro.', 'Libera eventuali residui di detersivo nel sifone.', 'Scollega la presa per 2 minuti per azzerare E20 e riprova.'], livello_rischio: 'basso', origine: 'community', success_count: 9, fail_count: 3, validata_da_esperto: 0, stato_validazione: 'approvata', autore_nome: 'Utente Community #412', created_at: '2026-12-15 09:00:00' },
      { id: 3, device_id: 1, sintomo_o_codice_errore: 'Non centrifuga / Errore UE', titolo_breve: 'Ridistribuzione carico sbilanciato e riavvio centrifuga', passi: ["Metti in pausa e attendi lo sblocco dell'oblò.", 'Separa capi pesanti concentrati su un lato e riavvia la centrifuga a 800 giri.'], livello_rischio: 'basso', origine: 'community', success_count: 7, fail_count: 1, validata_da_esperto: 0, stato_validazione: 'approvata', autore_nome: 'Utente Community #189', created_at: '2026-12-15 09:00:00' },
      { id: 4, device_id: 1, sintomo_o_codice_errore: "Perdita d'acqua dal motore / guasto elettrico", titolo_breve: 'Perdita interna su gruppo motore o dispersione elettrica', passi: ['Intervento bloccato per alto rischio.'], livello_rischio: 'alto_assistenza', origine: 'ufficiale_datasheet', success_count: 0, fail_count: 0, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet AquaClean', created_at: '2026-12-15 09:00:00' },
      { id: 5, device_id: 2, sintomo_o_codice_errore: 'Temperatura troppo alta / raffredda poco', titolo_breve: 'Controllo guarnizione porta, modalità Eco e bocchette No-Frost', passi: ['Imposta +4°C e disattiva ECO se la stanza è calda.', 'Libera le bocchette No-Frost posteriori da scatole o bottiglie.', 'Pulisci la guarnizione porta e verifica 5 cm di spazio dal muro.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 11, fail_count: 2, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet CoolMax', created_at: '2026-12-15 09:00:00' },
      { id: 6, device_id: 2, sintomo_o_codice_errore: 'Temperatura troppo alta / formazione brina', titolo_breve: 'Sbrinamento controllato condotti aria (12 ore)', passi: ['Sposta gli alimenti in borse termiche e scollega la spina.', 'Lascia le porte aperte 12 ore con panni assorbenti, asciuga e riaccendi.'], livello_rischio: 'basso', origine: 'community', success_count: 6, fail_count: 2, validata_da_esperto: 0, stato_validazione: 'approvata', autore_nome: 'Utente Community #274', created_at: '2026-12-15 09:00:00' },
      { id: 7, device_id: 2, sintomo_o_codice_errore: 'Guasto compressore / perdita gas refrigerante', titolo_breve: 'Anomalia circuito refrigerante R600a o blocco compressore', passi: ['Intervento bloccato per alto rischio.'], livello_rischio: 'alto_assistenza', origine: 'ufficiale_datasheet', success_count: 0, fail_count: 0, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet CoolMax', created_at: '2026-12-15 09:00:00' },
      { id: 8, device_id: 3, sintomo_o_codice_errore: 'Nessun segnale HDMI / schermo nero', titolo_breve: 'Verifica sorgente HDMI, cavo e power cycle completo', passi: ['Premi SOURCE/INPUT e verifica la porta HDMI corretta.', 'Ricollega saldamente il cavo HDMI o prova HDMI 3.', 'Stacca la presa di corrente della TV per 60 secondi completi e riaccendi.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 16, fail_count: 1, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet VisionPro', created_at: '2026-12-15 09:00:00' },
      { id: 9, device_id: 3, sintomo_o_codice_errore: 'Schermo nero / blocco app Smart', titolo_breve: 'Riavvio forzato OS da telecomando e reset HDMI-CEC', passi: ['Tieni premuto Power sul telecomando per 8 secondi consecutivi.', 'Disattiva e riattiva HDMI-CEC nelle Impostazioni Ingressi.'], livello_rischio: 'basso', origine: 'community', success_count: 8, fail_count: 3, validata_da_esperto: 0, stato_validazione: 'approvata', autore_nome: 'Utente Community #503', created_at: '2026-12-15 09:00:00' },
      { id: 10, device_id: 3, sintomo_o_codice_errore: 'Righe permanenti sul pannello / danno fisico', titolo_breve: 'Danno fisico al pannello LCD/OLED o guasto scheda interna', passi: ['Intervento bloccato per alto rischio.'], livello_rischio: 'alto_assistenza', origine: 'ufficiale_datasheet', success_count: 0, fail_count: 0, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet VisionPro', created_at: '2026-12-15 09:00:00' },
      { id: 11, device_id: 4, sintomo_o_codice_errore: 'E-TEMP-01 Sovratemperatura circuito raffreddamento', titolo_breve: 'Controllo livello glicole, valvola by-pass e pulizia scambiatore', passi: ['Verifica arresto sicuro da HMI e indossa guanti termici.', 'Controlla il livello acqua-glicole nel serbatoio polmone.', 'Verifica apertura valvola by-pass e pulisci le alette dello scambiatore.', 'Riavvia il circuito e monitora la temperatura sotto i 65°C.'], livello_rischio: 'medio', origine: 'ufficiale_datasheet', success_count: 9, fail_count: 2, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet HydroTech', created_at: '2026-12-15 09:00:00' },
      { id: 12, device_id: 4, sintomo_o_codice_errore: 'E-TEMP-01 Sovratemperatura circuito raffreddamento', titolo_breve: "Dritta del tecnico senior: spurgo sacca d'aria testa pompa e verifica sonda PT100", passi: ['A pompa ferma apri di 1/4 di giro la valvola di sfiato manuale sulla testa pompa.', 'Controlla e stringi la ghiera del connettore M12 della sonda PT100 (le vibrazioni causano picchi falsi).', 'Rilancia la pompa e verifica stabilizzazione lettura entro 30 secondi.'], livello_rischio: 'basso', origine: 'esperto', success_count: 12, fail_count: 1, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Ing. Elena De Luca (Tecnico Senior)', created_at: '2026-12-15 09:00:00' },
      { id: 13, device_id: 4, sintomo_o_codice_errore: 'E-FLOW-02 Basso flusso / filtro ostruito', titolo_breve: 'Pulizia cartuccia filtro a Y (F-01) su linea di mandata', passi: ['Metti la pompa C-01 in STOP e chiudi le valvole V-101 e V-102.', 'Scarica pressione residua, estrai e lava la cartuccia inox del filtro F-01.', 'Rimonta controllando O-ring, riapri le valvole e verifica portata > 30 L/min.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 10, fail_count: 1, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet HydroTech', created_at: '2026-12-15 09:00:00' },
      { id: 14, device_id: 4, sintomo_o_codice_errore: 'E-EL-09 Anomalia quadro elettrico 400V / inverter', titolo_breve: 'Guasto quadro elettrico sotto tensione 400V / inverter pompa', passi: ['Intervento bloccato per alta tensione 400V.'], livello_rischio: 'alto_assistenza', origine: 'ufficiale_datasheet', success_count: 0, fail_count: 0, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet HydroTech', created_at: '2026-12-15 09:00:00' },
      { id: 15, device_id: 4, sintomo_o_codice_errore: 'E-FLOW-02 Basso flusso / lettura instabile', titolo_breve: 'Controllo sporco sul flussostato magnetico post-filtro', passi: ['Verifica visivamente il vetrino spia del flussostato.', 'Esegui spurgo rapido 5 secondi e controlla i L/min sul PLC.'], livello_rischio: 'basso', origine: 'esperto', success_count: 2, fail_count: 0, validata_da_esperto: 0, stato_validazione: 'in_attesa', autore_nome: 'Luca Ferri (Proposta Operatore)', created_at: '2026-12-18 10:00:00' },
      { id: 16, device_id: 5, sintomo_o_codice_errore: 'Ugello ostruito / mancata estrusione', titolo_breve: 'Procedura Cold Pull e pulizia ugello 0,4 mm', passi: ['Preriscalda hotend a 220°C e pulisci con ago 0,4 mm.', 'Inserisci PLA chiaro, raffredda a 95°C ed esegui trazione decisa verso l\'alto (Cold Pull).'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 11, fail_count: 2, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet CoreX Lab', created_at: '2026-12-15 09:00:00' },
      { id: 17, device_id: 5, sintomo_o_codice_errore: 'Mancata adesione piano / distacco primo layer', titolo_breve: 'Sgrassaggio piastra PEI con IPA e calibrazione fine Z-Offset', passi: ['Pulisci la piastra magnetica PEI con alcool isopropilico IPA 99%.', 'Esegui Auto-Bed Leveling 9x9 e regola Z-Offset a passi di -0,02 mm.'], livello_rischio: 'basso', origine: 'esperto', success_count: 8, fail_count: 1, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Ing. Elena De Luca (Tecnico Senior)', created_at: '2026-12-15 09:00:00' },
      { id: 18, device_id: 5, sintomo_o_codice_errore: 'Errori calibrazione assi / layer shifting', titolo_breve: 'Controllo tensione cinghie CoreXY e homing assi', passi: ['Verifica guide lineari libere da residui e tensione cinghie CoreXY.', 'Avvia Calibrazione Assi & Input Shaper dal menu Strumenti.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 5, fail_count: 1, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet CoreX Lab', created_at: '2026-12-15 09:00:00' },
      { id: 19, device_id: 5, sintomo_o_codice_errore: 'Fili sottili (stringing) su stampe PETG', titolo_breve: 'Essiccazione bobina PETG 4h a 65°C e aumento retrazione', passi: ['Essicca la bobina PETG a 65°C per 4 ore.', 'Imposta retrazione 1,2 mm e riduci ugello a 235°C.'], livello_rischio: 'basso', origine: 'esperto', success_count: 1, fail_count: 0, validata_da_esperto: 0, stato_validazione: 'in_attesa', autore_nome: 'Luca Ferri (Proposta Operatore)', created_at: '2026-12-19 15:00:00' },
      { id: 20, device_id: 6, sintomo_o_codice_errore: 'Errore E24 / Non scarica acqua', titolo_breve: 'Pulizia microfiltro sul fondo e controllo braccio irroratore', passi: ['Rimuovi il cestello inferiore e svita il microfiltro cilindrico centrale.', 'Lava il filtro sotto acqua calda, rimonta fino allo scatto e avvia un risciacquo breve.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 10, fail_count: 1, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet EcoDish', created_at: '2026-12-15 09:00:00' },
      { id: 21, device_id: 7, sintomo_o_codice_errore: 'Errore F22 / Pressione impianto bassa', titolo_breve: 'Ripristino pressione acqua impianto a 1,2 bar e reset caldaia', passi: ['Verifica manometro sotto 0,8 bar a impianto freddo.', 'Apri lentamente il rubinetto blu sotto la caldaia fino a 1,2 bar poi richiudi.', 'Tieni premuto RESET per 3 secondi.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 13, fail_count: 1, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet EcoHeat', created_at: '2026-12-15 09:00:00' },
      { id: 22, device_id: 7, sintomo_o_codice_errore: 'Odore di gas / blocco fiamma persistente', titolo_breve: 'Sospetta fuga di gas o anomalia camera di combustione', passi: ['Intervento bloccato per rischio gas.'], livello_rischio: 'alto_assistenza', origine: 'ufficiale_datasheet', success_count: 0, fail_count: 0, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet EcoHeat', created_at: '2026-12-15 09:00:00' },
      { id: 23, device_id: 8, sintomo_o_codice_errore: 'Non scalda / display lampeggiante 00:00', titolo_breve: 'Impostazione orologio post-blackout e sblocco sicurezza bambini', passi: ['Tieni premuti + e - per 3 secondi e imposta ora corrente.', 'Se compare il lucchetto, tieni premuto Chiave/Orologio per 4 secondi.'], livello_rischio: 'basso', origine: 'ufficiale_datasheet', success_count: 8, fail_count: 0, validata_da_esperto: 1, stato_validazione: 'approvata', autore_nome: 'Datasheet ThermoChef', created_at: '2026-12-15 09:00:00' },
    ],
    diagnostics_log: [
      { id: 1, device_id: 1, user_id: 1, solution_id: 1, sintomo_segnalato: 'Scarico bloccato / Errore E20', esito: 'risolto', note_utente: 'Trovata una moneta da 20 centesimi nel filtro, ripartita subito!', durata_secondi: 215, timestamp: '2026-12-16 18:20:00' },
      { id: 2, device_id: 2, user_id: 1, solution_id: 5, sintomo_segnalato: 'Temperatura troppo alta nel vano frigo', esito: 'risolto', note_utente: 'Bocchetta No-Frost liberata, tornato a 4°C.', durata_secondi: 145, timestamp: '2026-12-18 11:05:00' },
      { id: 3, device_id: 3, user_id: 1, solution_id: 8, sintomo_segnalato: 'Nessun segnale HDMI dopo temporale', esito: 'risolto', note_utente: 'Power cycle di 60 secondi risolutivo.', durata_secondi: 110, timestamp: '2026-12-19 21:15:00' },
      { id: 4, device_id: 1, user_id: 1, solution_id: 4, sintomo_segnalato: "Perdita d'acqua dal motore durante centrifuga", esito: 'inviato_assistenza', note_utente: 'Blocco sicurezza automatico: inviato riepilogo assistenza.', durata_secondi: 65, timestamp: '2026-12-20 09:40:00' },
      { id: 5, device_id: 4, user_id: 2, solution_id: 12, sintomo_segnalato: 'E-TEMP-01 Sovratemperatura circuito raffreddamento (83°C)', esito: 'risolto', note_utente: "Spurgata sacca d'aria testa pompa e serrato PT100.", durata_secondi: 190, timestamp: '2026-12-17 08:45:00' },
      { id: 6, device_id: 4, user_id: 2, solution_id: 13, sintomo_segnalato: 'E-FLOW-02 Basso flusso rilevato dal PLC (14 L/min)', esito: 'risolto', note_utente: 'Cartuccia filtro F-01 pulita, portata tornata a 34 L/min.', durata_secondi: 280, timestamp: '2026-12-19 14:30:00' },
      { id: 7, device_id: 5, user_id: 2, solution_id: 17, sintomo_segnalato: 'Mancata adesione piano stampa PETG', esito: 'risolto', note_utente: 'Pulizia IPA + Z-Offset -0,04 mm secondo dritta senior.', durata_secondi: 165, timestamp: '2026-12-20 16:10:00' },
      { id: 8, device_id: 4, user_id: 2, solution_id: 14, sintomo_segnalato: 'E-EL-09 Anomalia quadro elettrico 400V su inverter pompa', esito: 'inviato_assistenza', note_utente: 'Procedura LOTO applicata e ticket PES/PAV aperto.', durata_secondi: 75, timestamp: '2026-12-21 10:15:00' },
    ],
    sensor_alerts: [],
    internal_messages: [
      { id: 1, sender_id: 4, recipient_id: 1, oggetto: 'Benvenuto su TechMate Casa — Catalogo aggiornato!', corpo: 'Ciao Marco, abbiamo appena caricato nel Catalogo Domestico anche Lavastoviglie EcoDish 14, Caldaia EcoHeat 24kW e Forno ThermoChef 70L. Rispondi pure se ti serve aggiungere un altro modello!', device_id: null, letto: 0, created_at: '2026-12-21 09:30:00' },
      { id: 2, sender_id: 2, recipient_id: 3, oggetto: 'Richiesta verifica procedura flussostato Pompa C-01', corpo: 'Ciao Elena, ho inviato una proposta sul controllo del flussostato magnetico per E-FLOW-02. Riesci a validarla nel Pannello Esperto?', device_id: 4, letto: 0, created_at: '2026-12-21 11:20:00' },
      { id: 3, sender_id: 3, recipient_id: 2, oggetto: 'Dritta PT100 su Pompa C-01 aggiornata', corpo: 'Ciao Luca, ho pubblicato la procedura validata per lo spurgo testa pompa e serraggio connettore M12 PT100 in caso di allarme E-TEMP-01.', device_id: 4, letto: 0, created_at: '2026-12-21 14:15:00' },
      { id: 4, sender_id: 1, recipient_id: 4, oggetto: 'Richiesta aggiunta Asciugatrice al catalogo', corpo: 'Salve Admin, sarebbe possibile aggiungere al catalogo TechMate Casa anche una asciugatrice a pompa di calore? Grazie!', device_id: null, letto: 0, created_at: '2026-12-22 08:45:00' },
    ],
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  const initial = buildInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db) {
  try {
    localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

function fail(status, error, extra = {}) {
  const err = new Error(error);
  err.status = status;
  err.payload = { error, ...extra };
  throw err;
}

function getAuthUser(db, token) {
  if (!token || !token.startsWith('demo-user-')) return null;
  const id = Number(token.replace('demo-user-', ''));
  const u = db.users.find((x) => x.id === id);
  if (!u) return null;
  return { id: u.id, nome: u.nome, email: u.email, ruolo: u.ruolo, organization_id: u.organization_id };
}

function formatNow() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function searchExcerpts(datasheets, queryText, limit = 3) {
  const qTokens = tokenize(queryText);
  const qCodes = extractCodes(queryText);
  const out = [];
  for (const ds of datasheets) {
    const chunks = String(ds.testo_estratto || '')
      .split(/\n{2,}/)
      .map((c) => c.trim())
      .filter((c) => c.length > 10);
    for (const chunk of chunks) {
      const norm = normalizeText(chunk);
      let score = 0;
      for (const code of qCodes) if (norm.includes(code)) score += 90;
      if (qTokens.length > 0) {
        let hits = 0;
        for (const t of qTokens) if (norm.includes(t)) hits += 1;
        score += (hits / qTokens.length) * 50 + hits * 4;
      } else {
        score = 10;
      }
      if (score > 8) {
        out.push({
          datasheet_id: ds.id,
          titolo_documento: ds.titolo_documento,
          file_pdf_url: ds.file_pdf_url,
          excerpt: chunk,
          score: Math.round(score),
        });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function handleStaticRequest(method, fullPath, body, token) {
  const db = loadDb();
  const [pathname, queryStr] = fullPath.split('?');
  const params = new URLSearchParams(queryStr || '');
  const user = getAuthUser(db, token);

  const requireAuth = () => {
    if (!user) fail(401, 'Accesso richiesto: effettua il login per continuare.');
  };
  const requireRole = (...roles) => {
    requireAuth();
    if (!roles.includes(user.ruolo)) {
      fail(403, `Operazione non consentita per il ruolo "${user.ruolo}". Ruoli richiesti: ${roles.join(', ')}.`);
    }
  };

  // --- HEALTH ---
  if (method === 'GET' && pathname === '/api/health') {
    return {
      status: 'ok',
      service: 'TechMate Demo Web (GitHub Pages)',
      ai: { configured: false, modeLabel: 'Motore Locale Deterministico (Browser Demo)' },
    };
  }

  // --- AUTH ---
  if (method === 'POST' && pathname === '/api/auth/login') {
    const cleanId = String(body?.email || body?.username || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const selectedRole = body?.ruolo;
    const found = db.users.find((u) => {
      const em = u.email.toLowerCase();
      const prefix = em.split('@')[0];
      return (em === cleanId || u.nome.toLowerCase() === cleanId || prefix === cleanId) && u.password === password;
    });
    if (!found) fail(401, 'Credenziali non valide. Controlla user e password.');
    if (selectedRole && found.ruolo !== selectedRole) {
      fail(403, `Il ruolo selezionato ("${selectedRole}") non corrisponde a questo account.`);
    }
    const safeUser = { id: found.id, nome: found.nome, email: found.email, ruolo: found.ruolo, organization_id: found.organization_id };
    return {
      token: `demo-user-${found.id}`,
      user: safeUser,
      organization: safeUser.organization_id ? { id: safeUser.organization_id, nome: 'Officina & Impianti FVG Demo' } : null,
    };
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const nome = String(body?.nome || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    if (!nome || !email || password.length < 4) fail(400, 'Inserisci nome, email valida e password di almeno 4 caratteri.');
    if (db.users.some((u) => u.email.toLowerCase() === email)) fail(409, 'Email già registrata.');
    const newUser = { id: db.nextIds.users++, nome, email, password, ruolo: 'domestico', organization_id: null };
    db.users.push(newUser);
    saveDb(db);
    const safeUser = { id: newUser.id, nome, email, ruolo: 'domestico', organization_id: null };
    return { token: `demo-user-${newUser.id}`, user: safeUser };
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    requireAuth();
    return {
      user,
      organization: user.organization_id ? { id: user.organization_id, nome: 'Officina & Impianti FVG Demo' } : null,
    };
  }

  // --- USERS (ADMIN FULL CRUD) ---
  if (method === 'GET' && pathname === '/api/users') {
    requireRole('admin');
    const users = db.users.map((u) => ({
      id: u.id,
      nome: u.nome,
      email: u.email,
      ruolo: u.ruolo,
      organization_id: u.organization_id,
      devices_count: db.user_devices.filter((ud) => ud.user_id === u.id).length,
      logs_count: db.diagnostics_log.filter((l) => l.user_id === u.id).length,
    }));
    return { users };
  }

  if (method === 'POST' && pathname === '/api/users') {
    requireRole('admin');
    const nome = String(body?.nome || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const ruolo = body?.ruolo || 'domestico';
    if (!nome || !email || password.length < 4) fail(400, 'Inserisci nome, email e password (min. 4 caratteri).');
    if (db.users.some((u) => u.email.toLowerCase() === email)) fail(409, 'Esiste già un utente con questa email.');
    const org = ruolo === 'operatore' || ruolo === 'esperto' ? body?.organization_id || 'org_fvg_demo' : null;
    const created = { id: db.nextIds.users++, nome, email, password, ruolo, organization_id: org };
    db.users.push(created);
    saveDb(db);
    return {
      user: { id: created.id, nome, email, ruolo, organization_id: org, devices_count: 0, logs_count: 0 },
      message: `Utente "${nome}" (${ruolo}) creato con successo.`,
    };
  }

  const userIdMatch = pathname.match(/^\/api\/users\/(\d+)$/);
  if (userIdMatch && method === 'PATCH') {
    requireRole('admin');
    const target = db.users.find((u) => u.id === Number(userIdMatch[1]));
    if (!target) fail(404, 'Utente non trovato.');
    const nextRole = body?.ruolo ?? target.ruolo;
    if (target.ruolo === 'admin' && nextRole !== 'admin' && db.users.filter((u) => u.ruolo === 'admin').length <= 1) {
      fail(400, "Impossibile declassare l'ultimo Admin attivo.");
    }
    target.nome = String(body?.nome ?? target.nome).trim();
    target.email = String(body?.email ?? target.email).trim().toLowerCase();
    target.ruolo = nextRole;
    target.organization_id = nextRole === 'operatore' || nextRole === 'esperto' ? body?.organization_id || 'org_fvg_demo' : null;
    if (body?.password) target.password = String(body.password);
    saveDb(db);
    return { user: { id: target.id, nome: target.nome, email: target.email, ruolo: target.ruolo, organization_id: target.organization_id } };
  }
  if (userIdMatch && method === 'DELETE') {
    requireRole('admin');
    const id = Number(userIdMatch[1]);
    if (id === user.id) fail(400, 'Non puoi eliminare il tuo account Admin connesso.');
    const target = db.users.find((u) => u.id === id);
    if (!target) fail(404, 'Utente non trovato.');
    if (target.ruolo === 'admin' && db.users.filter((u) => u.ruolo === 'admin').length <= 1) {
      fail(400, "Impossibile eliminare l'ultimo Admin.");
    }
    db.users = db.users.filter((u) => u.id !== id);
    db.user_devices = db.user_devices.filter((ud) => ud.user_id !== id);
    db.internal_messages = (db.internal_messages || []).filter((m) => m.sender_id !== id && m.recipient_id !== id);
    saveDb(db);
    return { ok: true, deleted_id: id };
  }

  // --- INTERNAL MESSAGES (MAIL INTERNA) ---
  const getAllowedRecipientsStatic = () => {
    if (user.ruolo === 'admin') return db.users.filter((u) => u.id !== user.id);
    if (user.ruolo === 'operatore' || user.ruolo === 'esperto') {
      return db.users.filter((u) => u.id !== user.id && (u.ruolo === 'admin' || u.organization_id === user.organization_id));
    }
    return db.users.filter((u) => u.id !== user.id && (u.ruolo === 'admin' || u.ruolo === 'domestico'));
  };

  if (method === 'GET' && pathname === '/api/messages/recipients') {
    requireAuth();
    return {
      recipients: getAllowedRecipientsStatic().map((u) => ({
        id: u.id, nome: u.nome, email: u.email, ruolo: u.ruolo, organization_id: u.organization_id,
      })),
    };
  }

  if (method === 'GET' && pathname === '/api/messages/unread-count') {
    requireAuth();
    const list = db.internal_messages || [];
    return { unread_count: list.filter((m) => m.recipient_id === user.id && !m.letto).length };
  }

  if (method === 'GET' && pathname === '/api/messages') {
    requireAuth();
    const box = params.get('box') || 'inbox';
    if (box === 'all' && user.ruolo !== 'admin') fail(403, 'Solo Admin può vedere tutte le mail.');
    const list = (db.internal_messages || [])
      .filter((m) => (box === 'all' ? true : box === 'sent' ? m.sender_id === user.id : m.recipient_id === user.id))
      .map((m) => {
        const s = db.users.find((x) => x.id === m.sender_id);
        const r = db.users.find((x) => x.id === m.recipient_id);
        const d = m.device_id ? db.devices.find((x) => x.id === m.device_id) : null;
        return {
          ...m,
          letto: Boolean(m.letto),
          sender_nome: s?.nome || 'Utente',
          sender_email: s?.email || '-',
          sender_ruolo: s?.ruolo || 'domestico',
          recipient_nome: r?.nome || 'Utente',
          recipient_email: r?.email || '-',
          recipient_ruolo: r?.ruolo || 'domestico',
          device_nome: d?.nome || null,
        };
      })
      .reverse();
    const unread_count = (db.internal_messages || []).filter((m) => m.recipient_id === user.id && !m.letto).length;
    return { messages: list, unread_count };
  }

  if (method === 'POST' && pathname === '/api/messages') {
    requireAuth();
    db.internal_messages = db.internal_messages || [];
    const oggetto = String(body?.oggetto || '').trim();
    const corpo = String(body?.corpo || '').trim();
    const device_id = body?.device_id ? Number(body.device_id) : null;
    if (!oggetto || !corpo) fail(400, 'Inserisci oggetto e messaggio.');

    if (body?.broadcast_role) {
      requireRole('admin');
      const targets =
        body.broadcast_role === 'all'
          ? db.users.filter((u) => u.id !== user.id)
          : db.users.filter((u) => u.id !== user.id && u.ruolo === body.broadcast_role);
      for (const t of targets) {
        db.internal_messages.push({
          id: db.nextIds.messages++,
          sender_id: user.id,
          recipient_id: t.id,
          oggetto,
          corpo,
          device_id,
          letto: 0,
          created_at: formatNow(),
        });
      }
      saveDb(db);
      return { ok: true, sent_count: targets.length, message: `Broadcast inviato a ${targets.length} utenti.` };
    }

    const recId = Number(body?.recipient_id);
    const allowedIds = new Set(getAllowedRecipientsStatic().map((u) => u.id));
    if (!allowedIds.has(recId)) fail(403, 'Destinatario non consentito.');
    const mail = {
      id: db.nextIds.messages++,
      sender_id: user.id,
      recipient_id: recId,
      oggetto,
      corpo,
      device_id,
      letto: 0,
      created_at: formatNow(),
    };
    db.internal_messages.push(mail);
    saveDb(db);
    return { ok: true, mail };
  }

  const msgReadMatch = pathname.match(/^\/api\/messages\/(\d+)\/read$/);
  if (msgReadMatch && method === 'PATCH') {
    requireAuth();
    const m = (db.internal_messages || []).find((x) => x.id === Number(msgReadMatch[1]));
    if (!m) fail(404, 'Messaggio non trovato.');
    if (user.ruolo !== 'admin' && m.recipient_id !== user.id) fail(403, 'Non autorizzato.');
    m.letto = 1;
    saveDb(db);
    return { ok: true };
  }

  const msgDelMatch = pathname.match(/^\/api\/messages\/(\d+)$/);
  if (msgDelMatch && method === 'DELETE') {
    requireAuth();
    const m = (db.internal_messages || []).find((x) => x.id === Number(msgDelMatch[1]));
    if (!m) fail(404, 'Messaggio non trovato.');
    if (user.ruolo !== 'admin' && m.sender_id !== user.id && m.recipient_id !== user.id) fail(403, 'Non autorizzato.');
    db.internal_messages = db.internal_messages.filter((x) => x.id !== m.id);
    saveDb(db);
    return { ok: true };
  }

  // --- DEVICES ---
  if (method === 'GET' && pathname === '/api/devices') {
    const ambito = params.get('ambito');
    const mine = params.get('mine') === 'true';
    const orgParam = params.get('organization_id');

    if (ambito === 'all') requireRole('admin');

    let list = [...db.devices];
    if (ambito === 'domestico') {
      list = list.filter((d) => d.ambito === 'domestico');
      if (mine) {
        if (!user) return { devices: [] };
        const myIds = new Set(db.user_devices.filter((ud) => ud.user_id === user.id).map((ud) => ud.device_id));
        list = list.filter((d) => myIds.has(d.id));
      }
    } else if (ambito === 'aziendale') {
      const targetOrg = user && user.ruolo !== 'admin' && user.organization_id ? user.organization_id : orgParam;
      list = list.filter((d) => d.ambito === 'aziendale' && (!targetOrg || d.organization_id === targetOrg));
    }

    const devices = list.map((d) => {
      const link = user ? db.user_devices.find((ud) => ud.user_id === user.id && ud.device_id === d.id) : null;
      return {
        ...d,
        datasheets_count: db.datasheets.filter((ds) => ds.device_id === d.id).length,
        solutions_count: db.solutions.filter((s) => s.device_id === d.id && s.stato_validazione === 'approvata').length,
        owners_count: db.user_devices.filter((ud) => ud.device_id === d.id).length,
        active_alerts_count: db.sensor_alerts.filter((a) => a.device_id === d.id && a.attivo).length,
        is_selected: Boolean(link),
        nickname: link?.nickname || '',
      };
    });
    return { devices };
  }

  if (method === 'POST' && pathname === '/api/devices/regenerate-qrs') {
    requireRole('admin');
    const base = String(body?.base_url || '').trim().replace(/\/$/, '');
    if (!/^https?:\/\/.+/i.test(base)) fail(400, 'URL base non valido.');
    db.qrBaseUrl = base;
    saveDb(db);
    return { ok: true, base_url: base, regenerated_count: db.devices.length, message: `QR Code aggiornati per ${db.devices.length} dispositivi su ${base}.` };
  }

  if (method === 'POST' && pathname === '/api/devices/my-devices') {
    requireRole('domestico', 'admin');
    const deviceId = Number(body?.device_id);
    const dev = db.devices.find((d) => d.id === deviceId && d.ambito === 'domestico');
    if (!dev) fail(404, 'Dispositivo non trovato nel catalogo domestico.');
    if (!db.user_devices.some((ud) => ud.user_id === user.id && ud.device_id === deviceId)) {
      db.user_devices.push({ user_id: user.id, device_id: deviceId, nickname: '' });
      saveDb(db);
    }
    return { ok: true, device_id: deviceId };
  }

  const myDevMatch = pathname.match(/^\/api\/devices\/my-devices\/(\d+)$/);
  if (myDevMatch && method === 'PATCH') {
    requireAuth();
    const deviceId = Number(myDevMatch[1]);
    const link = db.user_devices.find((ud) => ud.user_id === user.id && ud.device_id === deviceId);
    if (!link) fail(404, 'Dispositivo non presente nella tua lista.');
    link.nickname = String(body?.nickname || '').trim().slice(0, 60);
    saveDb(db);
    return { ok: true, device_id: deviceId, nickname: link.nickname };
  }
  if (myDevMatch && method === 'DELETE') {
    requireAuth();
    const deviceId = Number(myDevMatch[1]);
    db.user_devices = db.user_devices.filter((ud) => !(ud.user_id === user.id && ud.device_id === deviceId));
    saveDb(db);
    return { ok: true, device_id: deviceId };
  }

  const qrMatch = pathname.match(/^\/api\/devices\/(\d+)\/qr$/);
  if (qrMatch && method === 'GET') {
    const deviceId = Number(qrMatch[1]);
    const dev = db.devices.find((d) => d.id === deviceId);
    if (!dev) fail(404, 'Dispositivo non trovato.');
    const targetUrl = `${db.qrBaseUrl}/diagnosi/${deviceId}`;
    const dataUrl = await QRCode.toDataURL(targetUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    return { device_id: dev.id, nome: dev.nome, marca: dev.marca, modello: dev.modello, qr_code_path: dataUrl, target_url: targetUrl };
  }

  const dsPostMatch = pathname.match(/^\/api\/devices\/(\d+)\/datasheets$/);
  if (dsPostMatch && method === 'POST') {
    requireRole('admin', 'esperto');
    const deviceId = Number(dsPostMatch[1]);
    const dev = db.devices.find((d) => d.id === deviceId);
    if (!dev) fail(404, 'Dispositivo non trovato.');
    if (user.ruolo === 'esperto' && (dev.ambito !== 'aziendale' || dev.organization_id !== user.organization_id)) {
      fail(403, 'Un Esperto può caricare datasheet solo per i macchinari della propria azienda.');
    }
    const getVal = (k) => (body instanceof FormData ? body.get(k) : body?.[k]);
    const text = String(getVal('testo_estratto') || '').trim();
    const file = body instanceof FormData ? body.get('datasheet_pdf') : null;
    if (!text && !file) fail(400, 'Inserisci il testo del datasheet o allega un PDF.');
    const titolo = String(getVal('titolo_documento') || '').trim() || (file?.name || `Datasheet ${dev.nome}`);
    const ds = {
      id: db.nextIds.datasheets++,
      device_id: deviceId,
      titolo_documento: titolo,
      file_pdf_url: null,
      testo_estratto: text || `Documento PDF allegato in demo browser: ${file?.name}`,
      data_caricamento: formatNow(),
    };
    db.datasheets.push(ds);
    saveDb(db);
    return { datasheet: ds };
  }

  if (method === 'POST' && pathname === '/api/devices') {
    requireRole('admin');
    const getVal = (k) => (body instanceof FormData ? body.get(k) : body?.[k]);
    const nome = String(getVal('nome') || '').trim();
    const marca = String(getVal('marca') || '').trim();
    const modello = String(getVal('modello') || '').trim();
    const categoria = String(getVal('categoria') || '').trim();
    const ambito = getVal('ambito') === 'aziendale' ? 'aziendale' : 'domestico';
    if (!nome || !marca || !modello || !categoria) fail(400, 'Compila nome, marca, modello e categoria.');

    const dev = {
      id: db.nextIds.devices++,
      nome,
      marca,
      modello,
      categoria,
      ambito,
      organization_id: ambito === 'aziendale' ? 'org_fvg_demo' : null,
      stato_corrente: 'ok',
    };
    db.devices.push(dev);

    const dsText = String(getVal('testo_estratto') || '').trim();
    const dsTitle = String(getVal('titolo_documento') || '').trim();
    if (dsText) {
      db.datasheets.push({
        id: db.nextIds.datasheets++,
        device_id: dev.id,
        titolo_documento: dsTitle || `Datasheet ${nome}`,
        file_pdf_url: null,
        testo_estratto: dsText,
        data_caricamento: formatNow(),
      });
    }
    saveDb(db);
    return { device: dev, qr_target_url: `${db.qrBaseUrl}/diagnosi/${dev.id}` };
  }

  const devIdMatch = pathname.match(/^\/api\/devices\/(\d+)$/);
  if (devIdMatch && method === 'GET') {
    const deviceId = Number(devIdMatch[1]);
    const dev = db.devices.find((d) => d.id === deviceId);
    if (!dev) fail(404, 'Dispositivo non trovato.');
    const datasheets = db.datasheets.filter((ds) => ds.device_id === deviceId).reverse();
    const sols = db.solutions.filter((s) => s.device_id === deviceId && s.stato_validazione === 'approvata');
    const quickMap = new Map();
    for (const s of sols) {
      const k = s.sintomo_o_codice_errore;
      if (!quickMap.has(k) || s.livello_rischio === 'alto_assistenza') {
        quickMap.set(k, { label: k, livello_rischio: s.livello_rischio });
      }
    }
    const link = user ? db.user_devices.find((ud) => ud.user_id === user.id && ud.device_id === deviceId) : null;
    return {
      device: { ...dev, is_selected: Boolean(link), nickname: link?.nickname || '' },
      qr_target_url: `${db.qrBaseUrl}/diagnosi/${deviceId}`,
      datasheets,
      quick_symptoms: Array.from(quickMap.values()),
      active_alerts: db.sensor_alerts.filter((a) => a.device_id === deviceId && a.attivo),
    };
  }
  if (devIdMatch && method === 'PATCH') {
    requireRole('admin');
    const dev = db.devices.find((d) => d.id === Number(devIdMatch[1]));
    if (!dev) fail(404, 'Dispositivo non trovato.');
    dev.nome = String(body?.nome || dev.nome).trim();
    dev.marca = String(body?.marca || dev.marca).trim();
    dev.modello = String(body?.modello || dev.modello).trim();
    dev.categoria = String(body?.categoria || dev.categoria).trim();
    saveDb(db);
    return { device: dev };
  }
  if (devIdMatch && method === 'DELETE') {
    requireRole('admin');
    const id = Number(devIdMatch[1]);
    db.devices = db.devices.filter((d) => d.id !== id);
    db.user_devices = db.user_devices.filter((ud) => ud.device_id !== id);
    db.datasheets = db.datasheets.filter((ds) => ds.device_id !== id);
    db.solutions = db.solutions.filter((s) => s.device_id !== id);
    saveDb(db);
    return { ok: true, deleted_id: id };
  }

  // --- DIAGNOSIS ---
  if (method === 'POST' && pathname === '/api/diagnosis/query') {
    const dev = db.devices.find((d) => d.id === Number(body?.device_id));
    if (!dev) fail(404, 'Dispositivo non trovato.');
    const q = String(body?.sintomo || '').trim();
    const qTokens = tokenize(q);
    const qCodes = extractCodes(q);
    const approved = db.solutions.filter((s) => s.device_id === dev.id && s.stato_validazione === 'approvata');

    const scored = approved
      .map((s) => {
        const ns = normalizeText(s.sintomo_o_codice_errore);
        const nt = normalizeText(s.titolo_breve);
        const np = normalizeText((s.passi || []).join(' '));
        const sCodes = extractCodes(`${ns} ${nt}`);
        let score = q ? 0 : 10;
        if (q) {
          for (const c of qCodes) if (sCodes.includes(c) || ns.includes(c) || nt.includes(c)) score += 120;
          const nq = normalizeText(q);
          if (ns.includes(nq) || nq.includes(ns)) score += 65;
          if (nt.includes(nq) || nq.includes(nt)) score += 45;
          if (qTokens.length > 0) {
            const sHits = qTokens.filter((t) => ns.includes(t)).length;
            const tHits = qTokens.filter((t) => nt.includes(t)).length;
            const pHits = qTokens.filter((t) => np.includes(t)).length;
            score += (sHits / qTokens.length) * 45 + (tHits / qTokens.length) * 30 + (pHits / qTokens.length) * 15;
          }
        }
        return { s, score };
      })
      .sort((a, b) => b.score - a.score);

    const textDanger = inspectTextForDanger(q);
    const topHighRisk = scored.find((x) => x.score >= 45 && x.s.livello_rischio === 'alto_assistenza') ||
      (scored[0]?.score >= 18 && scored[0]?.s.livello_rischio === 'alto_assistenza' ? scored[0] : null);

    if (textDanger.isDangerous || topHighRisk) {
      return {
        device: dev,
        query: q,
        safety_blocked: true,
        safety: {
          blocked: true,
          categories: textDanger.isDangerous ? textDanger.categories : ['Intervento Classificato Alto Rischio'],
          matchedTerms: textDanger.isDangerous ? textDanger.matchedTerms : [topHighRisk.s.sintomo_o_codice_errore],
          reason: textDanger.isDangerous
            ? textDanger.reason
            : `Il guasto "${topHighRisk.s.titolo_breve}" è classificato ad alto rischio (alto_assistenza). Le istruzioni fai-da-te sono bloccate.`,
          passiveSafetySteps: PASSIVE_SAFETY_STEPS,
        },
        blocked_reference: topHighRisk ? { id: topHighRisk.s.id, sintomo_o_codice_errore: topHighRisk.s.sintomo_o_codice_errore, titolo_breve: topHighRisk.s.titolo_breve } : null,
        solutions: [],
        datasheet_excerpts: [],
        assistant: { engineLabel: 'Motore Locale Deterministico (Demo Web)', message: 'Blocco di sicurezza attivo: le istruzioni fai-da-te sono state disabilitate. Genera subito il riepilogo per l\'assistenza.' },
      };
    }

    const safeScored = scored.filter((x) => x.s.livello_rischio !== 'alto_assistenza');
    let picked = safeScored;
    if (q) {
      const max = safeScored[0]?.score || 0;
      picked = max >= 12 ? safeScored.filter((x) => x.score >= Math.max(12, max * 0.42)) : [];
    }

    const ranked = picked
      .map((x) => enrichSolution(x.s, x.score))
      .sort((a, b) => {
        if (a.priority_tier !== b.priority_tier) return a.priority_tier - b.priority_tier;
        const rA = a.success_rate ?? -1;
        const rB = b.success_rate ?? -1;
        if (rB !== rA) return rB - rA;
        return b.success_count - a.success_count;
      });

    const excerpts = searchExcerpts(db.datasheets.filter((d) => d.device_id === dev.id), q, 3);
    return {
      device: dev,
      query: q,
      safety_blocked: false,
      safety: { blocked: false },
      solutions: ranked,
      datasheet_excerpts: excerpts,
      assistant: {
        engineLabel: 'Motore Locale Deterministico (Demo Web)',
        message: ranked.length
          ? `Ho trovato ${ranked.length} procedure sicure per ${dev.nome}. Ti propongo per prima "${ranked[0].titolo_breve}" (${ranked[0].trust_label}).`
          : `Nessuna procedura esatta trovata per "${q}" su ${dev.nome}. Consulta il datasheet o invia un riepilogo all'assistenza.`,
      },
    };
  }

  if (method === 'POST' && pathname === '/api/diagnosis/how-to-use') {
    const dev = db.devices.find((d) => d.id === Number(body?.device_id));
    if (!dev) fail(404, 'Dispositivo non trovato.');
    const ds = db.datasheets.filter((d) => d.device_id === dev.id);
    const sections = searchExcerpts(ds, body?.domanda || 'guida uso manutenzione parametri', 4);
    return {
      device: dev,
      found: sections.length > 0,
      answer: sections.length ? `Indicazioni estratte dal datasheet ufficiale di ${dev.nome}:` : 'Nessun datasheet disponibile.',
      sections,
    };
  }

  if (method === 'POST' && pathname === '/api/diagnosis/feedback') {
    const dev = db.devices.find((d) => d.id === Number(body?.device_id));
    if (!dev) fail(404, 'Dispositivo non trovato.');
    const sol = body?.solution_id ? db.solutions.find((s) => s.id === Number(body.solution_id)) : null;
    if (sol) {
      if (body.esito === 'risolto') sol.success_count += 1;
      if (body.esito === 'non_risolto') sol.fail_count += 1;
    }
    if (body.esito === 'risolto') {
      dev.stato_corrente = 'ok';
      db.sensor_alerts.forEach((a) => {
        if (a.device_id === dev.id) a.attivo = 0;
      });
    }
    const log = {
      id: db.nextIds.logs++,
      device_id: dev.id,
      user_id: user?.id || null,
      solution_id: sol?.id || null,
      sintomo_segnalato: String(body?.sintomo_segnalato || 'Diagnosi guidata'),
      esito: body.esito,
      note_utente: String(body?.note_utente || ''),
      durata_secondi: Number(body?.durata_secondi) || 45,
      timestamp: formatNow(),
    };
    db.diagnostics_log.push(log);
    saveDb(db);
    return { log, device: dev, solution: sol ? enrichSolution(sol) : null };
  }

  const noteMatch = pathname.match(/^\/api\/diagnosis\/feedback\/(\d+)\/note$/);
  if (noteMatch && method === 'PATCH') {
    const log = db.diagnostics_log.find((l) => l.id === Number(noteMatch[1]));
    if (!log) fail(404, 'Log non trovato.');
    log.note_utente = String(body?.note_utente || '').trim();
    saveDb(db);
    return { log };
  }

  if (method === 'POST' && pathname === '/api/diagnosis/community-solution') {
    requireRole('domestico', 'admin');
    const dev = db.devices.find((d) => d.id === Number(body?.device_id) && d.ambito === 'domestico');
    if (!dev) fail(404, 'Dispositivo domestico non trovato.');
    const passi = Array.isArray(body?.passi) ? body.passi.filter(Boolean) : [];
    const danger = inspectTextForDanger(`${body?.sintomo_o_codice_errore} ${body?.titolo_breve} ${passi.join(' ')}`);
    if (danger.isDangerous) fail(422, `Soluzione bloccata per alto rischio (${danger.matchedTerms.join(', ')}).`, { blocked_by_safety: true });
    const sol = {
      id: db.nextIds.solutions++,
      device_id: dev.id,
      sintomo_o_codice_errore: body.sintomo_o_codice_errore,
      titolo_breve: body.titolo_breve,
      passi,
      livello_rischio: 'basso',
      origine: 'community',
      success_count: 1,
      fail_count: 0,
      validata_da_esperto: 0,
      stato_validazione: 'approvata',
      autore_nome: body.autore_nome || 'Utente Community Anonimo',
      created_at: formatNow(),
    };
    db.solutions.push(sol);
    saveDb(db);
    return { solution: enrichSolution(sol) };
  }

  if (method === 'POST' && pathname === '/api/diagnosis/operator-proposal') {
    requireRole('operatore', 'esperto', 'admin');
    const dev = db.devices.find((d) => d.id === Number(body?.device_id) && d.ambito === 'aziendale');
    if (!dev) fail(404, 'Macchinario aziendale non trovato.');
    const sol = {
      id: db.nextIds.solutions++,
      device_id: dev.id,
      sintomo_o_codice_errore: body.sintomo_o_codice_errore,
      titolo_breve: body.titolo_breve,
      passi: Array.isArray(body?.passi) ? body.passi.filter(Boolean) : [],
      livello_rischio: body.livello_rischio || 'basso',
      origine: 'esperto',
      success_count: 0,
      fail_count: 0,
      validata_da_esperto: 0,
      stato_validazione: 'in_attesa',
      autore_nome: `${user.nome} (Proposta Operatore)`,
      created_at: formatNow(),
    };
    db.solutions.push(sol);
    saveDb(db);
    return { solution: enrichSolution(sol) };
  }

  // --- SOLUTIONS (Admin / Esperto) ---
  if (method === 'GET' && pathname === '/api/solutions') {
    requireRole('admin', 'esperto');
    const scope = params.get('scope');
    const stato = params.get('stato_validazione');
    const origine = params.get('origine');
    const list = db.solutions
      .map((s) => {
        const d = db.devices.find((x) => x.id === s.device_id);
        return d ? { ...s, device_nome: d.nome, device_modello: d.modello, device_ambito: d.ambito, device_org: d.organization_id } : null;
      })
      .filter(Boolean)
      .filter((s) => (user.ruolo === 'esperto' || scope !== 'all' ? s.device_ambito === 'aziendale' : true))
      .filter((s) => (!stato || s.stato_validazione === stato))
      .filter((s) => (!origine || s.origine === origine))
      .reverse()
      .map((s) => enrichSolution(s));
    return { solutions: list };
  }

  if (method === 'POST' && pathname === '/api/solutions') {
    requireRole('admin', 'esperto');
    const dev = db.devices.find((d) => d.id === Number(body?.device_id));
    if (!dev) fail(404, 'Dispositivo non trovato.');
    const sol = {
      id: db.nextIds.solutions++,
      device_id: dev.id,
      sintomo_o_codice_errore: body.sintomo_o_codice_errore,
      titolo_breve: body.titolo_breve,
      passi: Array.isArray(body?.passi) ? body.passi.filter(Boolean) : [],
      livello_rischio: body.livello_rischio || 'basso',
      origine: body.origine || (user.ruolo === 'admin' ? 'ufficiale_datasheet' : 'esperto'),
      success_count: 0,
      fail_count: 0,
      validata_da_esperto: 1,
      stato_validazione: 'approvata',
      autore_nome: body.autore_nome || user.nome,
      created_at: formatNow(),
    };
    db.solutions.push(sol);
    saveDb(db);
    return { solution: enrichSolution(sol) };
  }

  const valMatch = pathname.match(/^\/api\/solutions\/(\d+)\/validate$/);
  if (valMatch && method === 'PATCH') {
    requireRole('admin', 'esperto');
    const sol = db.solutions.find((s) => s.id === Number(valMatch[1]));
    if (!sol) fail(404, 'Soluzione non trovata.');
    sol.validata_da_esperto = body.azione === 'approva' ? 1 : 0;
    sol.stato_validazione = body.azione === 'approva' ? 'approvata' : 'rifiutata';
    saveDb(db);
    return { solution: enrichSolution(sol) };
  }

  const solDelMatch = pathname.match(/^\/api\/solutions\/(\d+)$/);
  if (solDelMatch && method === 'DELETE') {
    requireRole('admin');
    db.solutions = db.solutions.filter((s) => s.id !== Number(solDelMatch[1]));
    saveDb(db);
    return { ok: true };
  }

  // --- ALERTS (PLC Simulator) ---
  if (method === 'POST' && pathname === '/api/alert') {
    const dev = db.devices.find((d) => d.id === Number(body?.device_id));
    if (!dev) fail(404, 'Dispositivo non trovato.');
    const liv = body?.livello === 'pre_allarme' ? 'pre_allarme' : 'allarme';
    dev.stato_corrente = liv;
    const alert = {
      id: db.nextIds.alerts++,
      device_id: dev.id,
      device_nome: dev.nome,
      device_modello: dev.modello,
      codice_errore: body.codice_errore || 'E-TEMP-01',
      valore_sensore: body.valore_sensore || '',
      messaggio: body.messaggio || 'Allarme sensore PLC',
      livello: liv,
      attivo: 1,
      stato_corrente: liv,
      created_at: formatNow(),
    };
    db.sensor_alerts.unshift(alert);
    saveDb(db);
    return { ok: true, alert };
  }

  if (method === 'GET' && pathname === '/api/alerts') {
    requireRole('admin', 'operatore', 'esperto');
    return { alerts: db.sensor_alerts.filter((a) => a.attivo) };
  }

  const ackMatch = pathname.match(/^\/api\/alerts\/(\d+)\/ack$/);
  if (ackMatch && method === 'PATCH') {
    requireRole('admin', 'operatore', 'esperto');
    const a = db.sensor_alerts.find((x) => x.id === Number(ackMatch[1]));
    if (a) {
      a.attivo = 0;
      const dev = db.devices.find((d) => d.id === a.device_id);
      if (dev && !db.sensor_alerts.some((x) => x.device_id === dev.id && x.attivo)) {
        dev.stato_corrente = 'ok';
      }
      saveDb(db);
    }
    return { ok: true };
  }

  // --- DASHBOARD ---
  if (method === 'GET' && pathname === '/api/dashboard') {
    const isCorp = params.get('ambito') === 'aziendale';
    if (isCorp) requireRole('admin', 'operatore', 'esperto');

    const scopedDevices = db.devices.filter((d) => (isCorp ? d.ambito === 'aziendale' : d.ambito === 'domestico'));
    const devIds = new Set(scopedDevices.map((d) => d.id));
    const logs = db.diagnostics_log.filter((l) => devIds.has(l.device_id));
    const risolti = logs.filter((l) => l.esito === 'risolto').length;
    const assistenza = logs.filter((l) => l.esito === 'inviato_assistenza').length;
    const avgSec = logs.length ? Math.round(logs.reduce((acc, l) => acc + l.durata_secondi, 0) / logs.length) : 0;

    const labels = { ufficiale_datasheet: 'Ufficiale (Datasheet)', esperto: 'Validata da Esperto', community: 'Community' };
    const success_by_source = ['ufficiale_datasheet', 'esperto', 'community'].map((orig) => {
      const sols = db.solutions.filter((s) => devIds.has(s.device_id) && s.origine === orig && s.stato_validazione === 'approvata' && s.livello_rischio !== 'alto_assistenza');
      const sCount = sols.reduce((a, s) => a + s.success_count, 0);
      const fCount = sols.reduce((a, s) => a + s.fail_count, 0);
      return { origine: orig, label: labels[orig], success_count: sCount, fail_count: fCount, solutions_count: sols.length, tasso_successo: sCount + fCount > 0 ? Math.round((sCount / (sCount + fCount)) * 100) : null };
    });

    const top_devices = scopedDevices.map((d) => {
      const dLogs = logs.filter((l) => l.device_id === d.id);
      return {
        id: d.id,
        nome: d.nome,
        modello: d.modello,
        segnalazioni: dLogs.length,
        risolti: dLogs.filter((l) => l.esito === 'risolto').length,
        assistenza: dLogs.filter((l) => l.esito === 'inviato_assistenza').length,
        non_risolti: dLogs.filter((l) => l.esito === 'non_risolto').length,
      };
    });

    const recent_logs = [...logs].reverse().slice(0, 25).map((l) => {
      const d = db.devices.find((x) => x.id === l.device_id);
      const u = db.users.find((x) => x.id === l.user_id);
      const s = db.solutions.find((x) => x.id === l.solution_id);
      const anonName = !isCorp && user?.ruolo !== 'admin' ? (user && l.user_id === user.id ? `${user.nome} (Tu)` : 'Utente Casa (anonimo)') : u?.nome || 'Utente';
      return { ...l, device_nome: d?.nome || '-', user_nome: anonName, solution_titolo: s?.titolo_breve || null };
    });

    return {
      ambito: isCorp ? 'aziendale' : 'domestico',
      kpi: {
        totale_interventi: logs.length,
        risolti_senza_assistenza: risolti,
        tasso_risoluzione_autonoma: logs.length ? Math.round((risolti / logs.length) * 100) : 0,
        inviati_assistenza: assistenza,
        durata_media_secondi: avgSec,
      },
      success_by_source,
      top_devices,
      recent_logs,
    };
  }

  const dsDelMatch = pathname.match(/^\/api\/devices\/(\d+)\/datasheets\/(\d+)$/);
  if (dsDelMatch && method === 'DELETE') {
    requireRole('admin');
    db.datasheets = db.datasheets.filter((ds) => !(ds.id === Number(dsDelMatch[2]) && ds.device_id === Number(dsDelMatch[1])));
    saveDb(db);
    return { ok: true };
  }

  const logDelMatch = pathname.match(/^\/api\/dashboard\/logs\/(\d+)$/);
  if (logDelMatch && method === 'DELETE') {
    requireRole('admin');
    db.diagnostics_log = db.diagnostics_log.filter((l) => l.id !== Number(logDelMatch[1]));
    saveDb(db);
    return { ok: true };
  }

  fail(404, `Endpoint non trovato (${method} ${pathname}).`);
}
