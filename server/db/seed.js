const { db } = require('./database');
const { generateDeviceQr } = require('../services/qrService');
const { hashPassword } = require('../services/authService');

/**
 * Popola automaticamente il database SQLite al primo avvio (solo se vuoto):
 * - 4 utenti demo con login reale (Domestico, Operatore, Esperto, Admin)
 * - 6 dispositivi nel Catalogo Domestico (i primi 3 già selezionati da Marco Bianchi, altri 3 pronti da scegliere!)
 * - 2 macchinari Aziendali (Officina & Impianti FVG Demo, con Pompa C-01 su id=4)
 * - Datasheet ufficiali, procedure con Trust Score, proposte in attesa e 8 record storici
 */
async function seedDatabaseIfEmpty() {
  const existingDevices = db.prepare('SELECT COUNT(*) AS count FROM devices').get().count;
  if (existingDevices > 0) {
    return { seeded: false };
  }

  const ORG_FVG = 'org_fvg_demo';

  const insertUser = db.prepare(`
    INSERT INTO users (id, nome, email, password_hash, ruolo, organization_id)
    VALUES (@id, @nome, @email, @password_hash, @ruolo, @organization_id)
  `);

  const insertDevice = db.prepare(`
    INSERT INTO devices (id, nome, marca, modello, categoria, ambito, organization_id, qr_code_path, stato_corrente)
    VALUES (@id, @nome, @marca, @modello, @categoria, @ambito, @organization_id, @qr_code_path, @stato_corrente)
  `);

  const insertUserDevice = db.prepare(`
    INSERT INTO user_devices (user_id, device_id) VALUES (?, ?)
  `);

  const insertDatasheet = db.prepare(`
    INSERT INTO datasheets (device_id, titolo_documento, file_pdf_url, testo_estratto)
    VALUES (@device_id, @titolo_documento, @file_pdf_url, @testo_estratto)
  `);

  const insertSolution = db.prepare(`
    INSERT INTO solutions (
      id, device_id, sintomo_o_codice_errore, titolo_breve, descrizione_passi,
      livello_rischio, origine, success_count, fail_count, validata_da_esperto,
      stato_validazione, autore_nome
    ) VALUES (
      @id, @device_id, @sintomo_o_codice_errore, @titolo_breve, @descrizione_passi,
      @livello_rischio, @origine, @success_count, @fail_count, @validata_da_esperto,
      @stato_validazione, @autore_nome
    )
  `);

  const insertLog = db.prepare(`
    INSERT INTO diagnostics_log (
      device_id, user_id, solution_id, sintomo_segnalato, esito, note_utente, durata_secondi, timestamp
    ) VALUES (
      @device_id, @user_id, @solution_id, @sintomo_segnalato, @esito, @note_utente, @durata_secondi, @timestamp
    )
  `);

  const seedTransaction = db.transaction(() => {
    // 1. Utenti con password hashate reali (credenziali demo documentate nella pagina Login e README)
    const users = [
      {
        id: 1,
        nome: 'Marco Bianchi',
        email: 'marco.bianchi@casa.local',
        password_hash: hashPassword('casa123'),
        ruolo: 'domestico',
        organization_id: null,
      },
      {
        id: 2,
        nome: 'Luca Ferri',
        email: 'luca.ferri@officinafvg.demo',
        password_hash: hashPassword('operatore123'),
        ruolo: 'operatore',
        organization_id: ORG_FVG,
      },
      {
        id: 3,
        nome: 'Ing. Elena De Luca',
        email: 'elena.deluca@officinafvg.demo',
        password_hash: hashPassword('esperto123'),
        ruolo: 'esperto',
        organization_id: ORG_FVG,
      },
      {
        id: 4,
        nome: 'Amministratore TechMate',
        email: 'admin@techmate.it',
        password_hash: hashPassword('admin123'),
        ruolo: 'admin',
        organization_id: null,
      },
    ];
    for (const u of users) insertUser.run(u);

    // 2. Dispositivi: ID 1-3 Domestici (selezionati di default), ID 4-5 Aziendali (Pompa C-01 = id 4),
    //    ID 6-8 Catalogo Domestico extra selezionabili dall'utente domestico!
    const devices = [
      {
        id: 1,
        nome: 'Lavatrice AquaClean 8kg',
        marca: 'AquaClean',
        modello: 'AC-8000 Pro',
        categoria: 'Elettrodomestici Lavaggio',
        ambito: 'domestico',
        organization_id: null,
        qr_code_path: '/uploads/qrcodes/device-1.png',
        stato_corrente: 'ok',
      },
      {
        id: 2,
        nome: 'Frigorifero CoolMax No-Frost',
        marca: 'CoolMax',
        modello: 'CM-380NF',
        categoria: 'Refrigerazione',
        ambito: 'domestico',
        organization_id: null,
        qr_code_path: '/uploads/qrcodes/device-2.png',
        stato_corrente: 'ok',
      },
      {
        id: 3,
        nome: 'Smart TV VisionPro 55"',
        marca: 'VisionPro',
        modello: 'VP-55UHD',
        categoria: 'Audio & Video',
        ambito: 'domestico',
        organization_id: null,
        qr_code_path: '/uploads/qrcodes/device-3.png',
        stato_corrente: 'ok',
      },
      {
        id: 4,
        nome: 'Circuito di Raffreddamento Industriale — Pompa C-01',
        marca: 'HydroTech Industrial',
        modello: 'HT-C01-400V',
        categoria: 'Impianti Termoidraulici',
        ambito: 'aziendale',
        organization_id: ORG_FVG,
        qr_code_path: '/uploads/qrcodes/device-4.png',
        stato_corrente: 'ok',
      },
      {
        id: 5,
        nome: 'Stampante 3D Laboratorio — CoreX Pro',
        marca: 'CoreX Lab',
        modello: 'CX-Pro-Dual',
        categoria: 'Prototipazione Rapida',
        ambito: 'aziendale',
        organization_id: ORG_FVG,
        qr_code_path: '/uploads/qrcodes/device-5.png',
        stato_corrente: 'ok',
      },
      // Modelli extra nel Catalogo Domestico gestito dall'Admin (l'utente domestico può sceglierli!)
      {
        id: 6,
        nome: 'Lavastoviglie EcoDish 14 Coperti',
        marca: 'EcoDish',
        modello: 'ED-1400 Silent',
        categoria: 'Elettrodomestici Cucina',
        ambito: 'domestico',
        organization_id: null,
        qr_code_path: '/uploads/qrcodes/device-6.png',
        stato_corrente: 'ok',
      },
      {
        id: 7,
        nome: 'Caldaia a Condensazione EcoHeat 24kW',
        marca: 'EcoHeat',
        modello: 'EH-24C Plus',
        categoria: 'Climatizzazione & Riscaldamento',
        ambito: 'domestico',
        organization_id: null,
        qr_code_path: '/uploads/qrcodes/device-7.png',
        stato_corrente: 'ok',
      },
      {
        id: 8,
        nome: 'Forno Elettrico Ventilato ThermoChef 70L',
        marca: 'ThermoChef',
        modello: 'TC-70V Inox',
        categoria: 'Elettrodomestici Cucina',
        ambito: 'domestico',
        organization_id: null,
        qr_code_path: '/uploads/qrcodes/device-8.png',
        stato_corrente: 'ok',
      },
    ];
    for (const d of devices) insertDevice.run(d);

    // Associa di default i primi 3 dispositivi domestici a Marco Bianchi (user_id = 1)
    // Gli altri 3 (id 6, 7, 8) restano disponibili nel Catalogo Domestico da scegliere!
    insertUserDevice.run(1, 1);
    insertUserDevice.run(1, 2);
    insertUserDevice.run(1, 3);

    // 3. Datasheet ufficiali (pre-caricati dall'Admin / Esperto)
    const datasheets = [
      {
        device_id: 1,
        titolo_documento: 'Manuale Tecnico & Uso — AquaClean AC-8000 Pro (Rev. 2.1)',
        file_pdf_url: null,
        testo_estratto: `[GUIDA ALL'USO E AVVIO RAPIDO]
Caricare il cestello fino a massimo 8 kg per cotone e 3,5 kg per sintetici. Inserire il detersivo nello scomparto II (lavaggio principale) e l'ammorbidente nel simbolo fiore senza superare la tacca MAX. Selezionare il programma con la manopola (Eco 40-60 per il minor consumo idrico ed elettrico) e premere Avvio/Pausa.

[MANUTENZIONE ORDINARIA]
Pulire il filtro di scarico in basso a destra ogni 30 lavaggi o in caso di scarico lento. Lasciare socchiuso l'oblò a fine ciclo per evitare cattivi odori e muffe sulla guarnizione. Eseguire un ciclo a 60°C a vuoto ogni 2 mesi per l'igiene del cestello.

[CODICI ERRORE E RISOLUZIONE]
- Errore E20 / Scarico bloccato: pompa o filtro di scarico ostruiti da monete/pelucchi oppure tubo di scarico piegato. Svuotare l'acqua residua con il tubicino di emergenza, svitare il filtro e risciacquare sotto acqua corrente.
- Errore UE / Non centrifuga: carico sbilanciato (es. singolo tappeto o accappatoio pesante). Aprire l'oblò a fine pausa, ridistribuire il bucato e riavviare la centrifuga a 800 giri.

[SICUREZZA CRITICA]
In caso di perdita d'acqua dal fondo/motore, scatto del salvavita o odore di bruciato, scollegare immediatamente la spina dall'interruttore generale e NON inclinare o aprire la scocca: contattare l'assistenza tecnica autorizzata.`,
      },
      {
        device_id: 2,
        titolo_documento: 'Scheda Tecnica & Guida Utente — CoolMax CM-380NF No-Frost',
        file_pdf_url: null,
        testo_estratto: `[GUIDA ALL'USO E IMPOSTAZIONI CONSIGLIATE]
Temperatura consigliata: +4°C per il vano frigorifero e -18°C per il congelatore. Premere il tasto MODE per selezionare la modalità ECO (+5°C / -18°C) ideale per risparmio energetico quotidiano. Premere SUPER COOL prima di caricare grandi quantità di spesa fresca. Lasciare almeno 5 cm di spazio dal muro posteriore per lo scambio termico.

[MANUTENZIONE ORDINARIA]
Pulire le guarnizioni magnetiche delle porte con un panno tiepido e bicarbonato ogni 3 mesi per mantenere la tenuta ermetica. Verificare che le bocchette di ventilazione interne No-Frost sul pannello posteriore non siano ostruite da confezioni o bottiglie.

[RISOLUZIONE PROBLEMI COMUNI]
- Temperatura troppo alta / poco freddo: controllare che la porta chiuda correttamente, verificare la tenuta della guarnizione (prova del foglio di carta), disattivare temporaneamente la modalità Eco se l'ambiente supera i 28°C e liberare le bocchette d'aria interne.
- Formazione di ghiaccio nel condotto aria: eseguire uno sbrinamento controllato di 12 ore a porte aperte e spina scollegata.

[SICUREZZA CRITICA]
Il circuito refrigerante contiene gas isobutano (R600a) in pressione. In caso di rumori anomali continui del compressore, tubi posteriori danneggiati o sospetta perdita di gas refrigerante, non usare oggetti appuntiti e contattare subito l'assistenza autorizzata.`,
      },
      {
        device_id: 3,
        titolo_documento: 'Manuale Rapido & Diagnostica — Smart TV VisionPro VP-55UHD',
        file_pdf_url: null,
        testo_estratto: `[GUIDA ALL'USO E CONNESSIONI]
Il televisore dispone di 3 ingressi HDMI (HDMI 2 supporta eARC per soundbar), 2 porte USB, Wi-Fi Dual Band e LAN Ethernet. Premere il tasto SOURCE/INPUT sul telecomando per passare tra TV Digitale, HDMI 1, HDMI 2 e HDMI 3. Premere HOME per accedere alle app Smart e alle impostazioni immagine (Modalità Cinema consigliata per film, Modalità Gioco per console).

[PROCEDURA DI RESET E DIAGNOSTICA]
- Nessun segnale HDMI / schermo nero: verificare che il cavo HDMI sia inserito a fondo su entrambe le estremità, selezionare l'ingresso HDMI corretto con SOURCE, provare una porta HDMI diversa e, se il problema persiste, eseguire un power cycle completo staccando la presa elettrica per 60 secondi.
- Blocco sistema operativo o schermo nero con audio attivo: tenere premuto il tasto Power sul telecomando per 8 secondi per forzare il riavvio completo del sistema Android/Smart OS.

[SICUREZZA CRITICA]
Non aprire mai il pannello posteriore: all'interno sono presenti condensatori ad alta tensione anche a TV spenta. In presenza di righe colorate permanenti sul pannello, crepe del vetro, fumo o guasto scheda fisica di alimentazione, contattare esclusivamente il centro assistenza.`,
      },
      {
        device_id: 4,
        titolo_documento: 'Manuale Operativo & Manutenzione — Pompa C-01 HydroTech HT-C01-400V',
        file_pdf_url: null,
        testo_estratto: `[PARAMETRI NOMINALI E AVVIO IMPIANTO]
Circuito chiuso acqua-glicole (30%). Temperatura di esercizio nominale: 45°C - 65°C. Soglia pre-allarme PLC: 75°C. Soglia allarme critico: 80°C. Portata nominale: 35 L/min a 2,4 bar. Prima dell'avviamento verificare pressione manometro vaso di espansione (1,8 - 2,2 bar) e apertura valvole manuali V-101 e V-102.

[MANUTENZIONE PREVENTIVA]
Controllare settimanalmente il livello nel serbatoio polmone e l'assenza di bolle d'aria dal misuratore di flusso. Pulire la cartuccia del filtro a Y (F-01) ogni 500 ore di funzionamento o su allarme E-FLOW-02. Verificare la pulizia delle alette dello scambiatore aria/acqua.

[CODICI ERRORE PLC / SENSORI]
- E-TEMP-01 (Sovratemperatura circuito raffreddamento > 80°C): verificare livello glicole, controllare apertura valvola by-pass termostatica, verificare pulizia scambiatore e spurgare eventuali sacche d'aria sulla valvola alta testa pompa.
- E-FLOW-02 (Basso flusso < 18 L/min): chiudere valvole di intercettazione a monte/valle del filtro a Y, scaricare pressione residua, estrarre e pulire la rete filtrante da incrostazioni o residui.

[SICUREZZA CRITICA — ALTO RISCHIO]
- E-EL-09 (Anomalia quadro elettrico 400V / fault inverter pompa): presenza di alta tensione trifase 400V AC. È severamente vietato all'operatore aprire il quadro elettrico sotto tensione o resettare manualmente cablaggi/inverter interni. Applicare procedura LOTO e chiamare manutenzione elettrica certificata PES/PAV.`,
      },
      {
        device_id: 5,
        titolo_documento: 'Manuale Tecnico Laboratorio — Stampante 3D CoreX Pro Dual',
        file_pdf_url: null,
        testo_estratto: `[GUIDA ALL'USO E PROFILI MATERIALI]
Accendere l'interruttore posteriore e attendere il self-test di homing. Temperature consigliate: PLA (ugello 205°C, piano 60°C), PETG (ugello 235°C, piano 80°C), ABS (ugello 250°C, piano 100°C a camera chiusa). Per caricare il filamento: menu Filamento -> Carica, tagliare la punta a 45° e inserire nel sensore fino all'estrusore.

[MANUTENZIONE E CALIBRAZIONE]
Pulire il piatto magnetico PEI prima di ogni stampa critica con alcool isopropilico (IPA 99%). Eseguire l'Auto-Bed Leveling (Mesh 9x9) dal menu Calibrazione dopo ogni sostituzione dell'ugello o spostamento della stampante.

[RISOLUZIONE GUASTI COMUNI]
- Ugello ostruito / mancata estrusione: scaldare l'hotend a 220°C, inserire delicatamente l'ago calibrato da 0,4 mm ed eseguire una procedura Cold Pull (raffreddamento a 95°C con filamento PLA e trazione decisa verso l'alto).
- Mancata adesione primo layer: pulire il piano PEI con IPA, controllare la temperatura del piatto e rifinire lo Z-offset in Live-Adjust (-0,02 / -0,05 mm).
- Errori calibrazione assi / Layer Shifting: verificare che non vi siano ostacoli meccanici sulle guide lineari, controllare la tensione delle cinghie CoreXY e rilanciare la calibrazione automatica.`,
      },
      {
        device_id: 6,
        titolo_documento: 'Manuale Ufficiale — Lavastoviglie EcoDish ED-1400 Silent',
        file_pdf_url: null,
        testo_estratto: `[GUIDA ALL'USO E PROGRAMMI]
Rimuovere i residui grossolani prima di caricare i cestelli. Programma Eco 50°C consigliato per il lavaggio quotidiano a basso consumo. Riempire il serbatoio sale rigenerante quando si accende la spia S sul pannello e regolare il brillantante sul livello 3.

[MANUTENZIONE ORDINARIA]
Pulire il gruppo microfiltro cilindrico sul fondo vasca ogni 15 lavaggi sotto acqua corrente. Controllare che gli ugelli dei bracci irroratori rotanti non siano ostruiti da semi o residui di calcare.

[CODICI ERRORE COMUNI]
- Errore E24 / Non scarica acqua: microfiltro sul fondo intasato o copertura pompa di scarico bloccata.
- Stoviglie opache / aloni bianchi: livello sale rigenerante esaurito o coperchio serbatoio sale non avvitato bene.`,
      },
      {
        device_id: 7,
        titolo_documento: 'Libretto Uso & Sicurezza — Caldaia EcoHeat EH-24C Plus',
        file_pdf_url: null,
        testo_estratto: `[GUIDA ALL'USO E PRESSIONE IMPIANTO]
La pressione dell'acqua sul manometro a impianto freddo deve trovarsi tra 1,0 e 1,5 bar. Temperatura consigliata acqua sanitaria: 48°C; riscaldamento termosifoni: 60°C. In caso di breve assenza attivare la modalità Eco/Antigelo.

[RISOLUZIONE PROBLEMI UTENTE]
- Errore F22 / Pressione impianto bassa (< 0,7 bar): aprire lentamente il rubinetto blu di caricamento sotto la caldaia fino a raggiungere 1,2 bar sul manometro, poi richiuderlo saldamente e premere RESET per 3 secondi.

[SICUREZZA CRITICA — GAS]
In caso di odore di gas, errore fiamma persistente o perdita dalla camera di combustione, chiudere subito la valvola generale del gas, arieggiare il locale, non azionare interruttori elettrici e chiamare un tecnico abilitato.`,
      },
      {
        device_id: 8,
        titolo_documento: 'Manuale Utente — Forno Elettrico ThermoChef TC-70V Inox',
        file_pdf_url: null,
        testo_estratto: `[GUIDA ALL'USO E FUNZIONI]
Al primo avvio impostare l'orologio digitale tenendo premuti i tasti + e - contemporaneamente: il forno non si attiva in riscaldamento se l'orologio lampeggia su 00:00. Usare Cottura Ventilata (180°C) per cotture uniformi su più livelli e Statico (200°C) per pane e lievitati.

[MANUTENZIONE E RISOLUZIONE]
- Il forno si accende ma non scalda: verificare che l'orologio/timer non sia in stato lampeggiante 00:00 o blocco sicurezza bambini attivo (icona lucchetto).
- Vetro interno appannato: lasciare lo sportello socchiuso 5 minuti a fine cottura e verificare integrità della guarnizione perimetrale.`,
      },
    ];
    for (const ds of datasheets) insertDatasheet.run(ds);

    // 4. Soluzioni ordinate per origine/rischio/Trust Score + 2 proposte in attesa per Pannello Esperto
    const solutions = [
      // --- Dispositivo 1: Lavatrice AquaClean 8kg ---
      {
        id: 1,
        device_id: 1,
        sintomo_o_codice_errore: 'Scarico bloccato / Errore E20',
        titolo_breve: 'Pulizia filtro pompa di scarico e controllo tubo',
        descrizione_passi: JSON.stringify([
          'Spegni la lavatrice dal pannello frontale e posiziona un asciugamano e una bacinella bassa sotto lo sportellino in basso a destra.',
          "Apri lo sportellino di ispezione, estrai il tubicino nero di emergenza e rimuovi il tappino per far defluire l'acqua residua nella bacinella.",
          'Svita lentamente il filtro in senso antiorario, rimuovi eventuali monete, bottoni o pelucchi accumulati e risciacqua il filtro sotto acqua corrente.',
          'Controlla che la girante interna ruoti liberamente con un dito, riavvita bene il filtro e verifica che il tubo di scarico posteriore non sia piegato o schiacciato.',
          'Avvia un ciclo breve di solo scarico/centrifuga per confermare il ripristino.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 14,
        fail_count: 2,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet AquaClean',
      },
      {
        id: 2,
        device_id: 1,
        sintomo_o_codice_errore: 'Scarico bloccato / Errore E20',
        titolo_breve: 'Verifica sifone a muro e reset elettronico ciclo',
        descrizione_passi: JSON.stringify([
          'Controlla il raccordo dove il tubo di scarico della lavatrice si collega al sifone del lavandino o allo scarico a muro: spesso si accumulano residui di detersivo.',
          'Scollega il tubo dal raccordo (con una bacinella sotto) e verifica che il passaggio nel sifone sia completamente libero.',
          "Ricollega saldamente il tubo, stacca la presa elettrica della lavatrice per 2 minuti per azzerare l'errore E20 in memoria.",
          'Ricollega la corrente ed esegui un risciacquo di prova.',
        ]),
        livello_rischio: 'basso',
        origine: 'community',
        success_count: 9,
        fail_count: 3,
        validata_da_esperto: 0,
        stato_validazione: 'approvata',
        autore_nome: 'Utente Community #412',
      },
      {
        id: 3,
        device_id: 1,
        sintomo_o_codice_errore: 'Non centrifuga / Errore UE',
        titolo_breve: 'Ridistribuzione carico sbilanciato e riavvio centrifuga',
        descrizione_passi: JSON.stringify([
          "Premi Pausa e attendi lo sblocco dell'oblò (circa 1-2 minuti).",
          'Apri il cestello e separa eventuali capi arrotolati o troppo pesanti concentrati da un solo lato (es. tappeti o lenzuola).',
          'Se hai lavato un solo capo molto pesante, aggiungi 2 asciugamani per bilanciare il peso del tamburo.',
          "Richiudi l'oblò e seleziona il programma Centrifuga impostando una velocità intermedia (800 giri).",
        ]),
        livello_rischio: 'basso',
        origine: 'community',
        success_count: 7,
        fail_count: 1,
        validata_da_esperto: 0,
        stato_validazione: 'approvata',
        autore_nome: 'Utente Community #189',
      },
      {
        id: 4,
        device_id: 1,
        sintomo_o_codice_errore: "Perdita d'acqua dal motore / guasto elettrico",
        titolo_breve: 'Perdita interna su gruppo motore o dispersione elettrica',
        descrizione_passi: JSON.stringify([
          'Intervento bloccato per alto rischio: richiedere assistenza tecnica autorizzata.',
        ]),
        livello_rischio: 'alto_assistenza',
        origine: 'ufficiale_datasheet',
        success_count: 0,
        fail_count: 0,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet AquaClean',
      },

      // --- Dispositivo 2: Frigorifero CoolMax No-Frost ---
      {
        id: 5,
        device_id: 2,
        sintomo_o_codice_errore: 'Temperatura troppo alta / raffredda poco',
        titolo_breve: 'Controllo guarnizione porta, modalità Eco e bocchette No-Frost',
        descrizione_passi: JSON.stringify([
          'Controlla sul display frontale che la temperatura del vano frigo sia impostata su +4°C e disattiva la modalità ECO se la stanza è molto calda.',
          'Verifica che nessuna confezione o bottiglia blocchi le feritoie di circolazione aria No-Frost sulla parete interna posteriore.',
          'Esegui la prova del foglio di carta sulla guarnizione della porta: chiudi la porta su un foglio A4; se scivola via senza resistenza, pulisci la guarnizione con acqua tiepida e bicarbonato.',
          'Assicurati che il frigorifero disti almeno 5 cm dalla parete posteriore per consentire la dissipazione del calore.',
          'Attendi 3-4 ore senza aprire frequentemente lo sportello e ricontrolla la temperatura interna.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 11,
        fail_count: 2,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet CoolMax',
      },
      {
        id: 6,
        device_id: 2,
        sintomo_o_codice_errore: 'Temperatura troppo alta / formazione brina',
        titolo_breve: 'Sbrinamento controllato condotti aria (12 ore)',
        descrizione_passi: JSON.stringify([
          'Sposta gli alimenti deperibili in borse termiche con ghiaccioli.',
          'Spegni il frigorifero dal pannello e scollega la spina elettrica.',
          "Lascia entrambe le porte aperte per 12 ore posizionando un panno assorbente sul pavimento davanti al vano freezer per raccogliere l'acqua di scioglimento.",
          'Asciuga accuratamente ripiani e pareti interne, ricollega la corrente e attendi 4 ore prima di ricaricare gli alimenti.',
        ]),
        livello_rischio: 'basso',
        origine: 'community',
        success_count: 6,
        fail_count: 2,
        validata_da_esperto: 0,
        stato_validazione: 'approvata',
        autore_nome: 'Utente Community #274',
      },
      {
        id: 7,
        device_id: 2,
        sintomo_o_codice_errore: 'Guasto compressore / perdita gas refrigerante',
        titolo_breve: 'Anomalia circuito refrigerante R600a o blocco compressore',
        descrizione_passi: JSON.stringify([
          'Intervento bloccato per alto rischio gas/pressione: contattare centro assistenza.',
        ]),
        livello_rischio: 'alto_assistenza',
        origine: 'ufficiale_datasheet',
        success_count: 0,
        fail_count: 0,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet CoolMax',
      },

      // --- Dispositivo 3: Smart TV VisionPro 55" ---
      {
        id: 8,
        device_id: 3,
        sintomo_o_codice_errore: 'Nessun segnale HDMI / schermo nero',
        titolo_breve: 'Verifica sorgente HDMI, cavo e power cycle completo',
        descrizione_passi: JSON.stringify([
          "Premi il tasto SOURCE/INPUT sul telecomando e seleziona l'esatta porta HDMI a cui è collegato il dispositivo esterno (es. HDMI 1 o HDMI 2).",
          'Scollega e ricollega saldamente il cavo HDMI sia sul retro della TV sia sul decoder/console, oppure prova una porta HDMI libera (es. HDMI 3).',
          'Se lo schermo resta nero, scollega il cavo di alimentazione della TV dalla presa a muro e attendi 60 secondi completi per scaricare la memoria temporanea.',
          'Ricollega la corrente e riaccendi prima la TV e poi la sorgente HDMI collegata.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 16,
        fail_count: 1,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet VisionPro',
      },
      {
        id: 9,
        device_id: 3,
        sintomo_o_codice_errore: 'Schermo nero / blocco app Smart',
        titolo_breve: 'Riavvio forzato OS da telecomando e reset HDMI-CEC',
        descrizione_passi: JSON.stringify([
          'Punta il telecomando verso il LED inferiore della TV e tieni premuto il tasto Power per 8 secondi consecutivi finché compare il logo VisionPro.',
          "Al riavvio entra in Impostazioni -> Ingressi -> Controllo HDMI-CEC, disattivalo e riattivalo per rifare l'handshake video.",
          "Se il blocco avveniva su un'app di streaming, vai in Impostazioni -> App -> Svuota cache dell'app interessata.",
        ]),
        livello_rischio: 'basso',
        origine: 'community',
        success_count: 8,
        fail_count: 3,
        validata_da_esperto: 0,
        stato_validazione: 'approvata',
        autore_nome: 'Utente Community #503',
      },
      {
        id: 10,
        device_id: 3,
        sintomo_o_codice_errore: 'Righe permanenti sul pannello / danno fisico',
        titolo_breve: 'Danno fisico al pannello LCD/OLED o guasto scheda interna',
        descrizione_passi: JSON.stringify([
          'Intervento bloccato per rischio elettrico/danno hardware: rivolgersi a centro assistenza autorizzato.',
        ]),
        livello_rischio: 'alto_assistenza',
        origine: 'ufficiale_datasheet',
        success_count: 0,
        fail_count: 0,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet VisionPro',
      },

      // --- Dispositivo 4: Pompa C-01 (Aziendale — Officina & Impianti FVG Demo) ---
      {
        id: 11,
        device_id: 4,
        sintomo_o_codice_errore: 'E-TEMP-01 Sovratemperatura circuito raffreddamento',
        titolo_breve: 'Controllo livello glicole, valvola by-pass e pulizia scambiatore',
        descrizione_passi: JSON.stringify([
          'Verifica dal pannello HMI che la pompa sia in stato di arresto sicuro o marcia ridotta e indossa guanti resistenti al calore.',
          'Controlla il livello visivo nel serbatoio polmone acqua-glicole: se sotto la tacca MIN, rabbocca con miscela pronta al 30% a circuito raffreddato.',
          'Ispeziona la posizione della valvola termostatica di by-pass e assicurati che non sia rimasta bloccata in ricircolo chiuso.',
          'Verifica che le alette dello scambiatore aria/acqua siano libere da polvere industriale o trucioli e pulisci con aria compressa a bassa pressione.',
          'Riavvia il ciclo di raffreddamento e monitora la discesa della temperatura sotto i 65°C per almeno 5 minuti.',
        ]),
        livello_rischio: 'medio',
        origine: 'ufficiale_datasheet',
        success_count: 9,
        fail_count: 2,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet HydroTech',
      },
      {
        id: 12,
        device_id: 4,
        sintomo_o_codice_errore: 'E-TEMP-01 Sovratemperatura circuito raffreddamento',
        titolo_breve: "Dritta del tecnico senior: spurgo sacca d'aria testa pompa e verifica sonda PT100",
        descrizione_passi: JSON.stringify([
          "Su questa linea C-01 dopo i rabbocchi si forma spesso una micro-bolla d'aria sul punto alto: a pompa ferma e guanti termici indossati, apri di 1/4 di giro la valvola di sfiato manuale posta sulla testa pompa fino a far uscire solo fluido continuo.",
          'Verifica il connettore M12 della sonda di temperatura PT100 sul collettore di mandata (le vibrazioni della pompa tendono ad allentare la ghiera causando picchi falsi sopra gli 80°C).',
          "Stringi a mano la ghiera del connettore M12 e controlla sull'HMI che la lettura si stabilizzi entro 30 secondi.",
          "Rilancia la pompa in manuale a bassa velocità e verifica l'assenza di rumore di cavitazione.",
        ]),
        livello_rischio: 'basso',
        origine: 'esperto',
        success_count: 12,
        fail_count: 1,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Ing. Elena De Luca (Tecnico Senior)',
      },
      {
        id: 13,
        device_id: 4,
        sintomo_o_codice_errore: 'E-FLOW-02 Basso flusso / filtro ostruito',
        titolo_breve: 'Pulizia cartuccia filtro a Y (F-01) su linea di mandata',
        descrizione_passi: JSON.stringify([
          "Metti la pompa C-01 in STOP dal pannello operatore e attendi l'arresto completo.",
          'Chiudi le due valvole manuali di intercettazione V-101 (monte) e V-102 (valle) attorno al filtro a Y.',
          'Posiziona la vaschetta di raccolta, scarica la pressione residua dal rubinetto di drenaggio e svita il tappo del filtro F-01.',
          "Estrai la cartuccia in acciaio inox, lavala in controcorrente rimuovendo residui e morchie, poi rimonta controllando l'O-ring di tenuta.",
          'Riapri gradualmente V-101 e V-102, riavvia la pompa e verifica che la portata torni sopra i 30 L/min.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 10,
        fail_count: 1,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet HydroTech',
      },
      {
        id: 14,
        device_id: 4,
        sintomo_o_codice_errore: 'E-EL-09 Anomalia quadro elettrico 400V / inverter',
        titolo_breve: 'Guasto quadro elettrico sotto tensione 400V / inverter pompa',
        descrizione_passi: JSON.stringify([
          'Intervento bloccato per alta tensione 400V: applicare LOTO e chiamare manutenzione elettrica PES/PAV.',
        ]),
        livello_rischio: 'alto_assistenza',
        origine: 'ufficiale_datasheet',
        success_count: 0,
        fail_count: 0,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet HydroTech',
      },
      {
        id: 15,
        device_id: 4,
        sintomo_o_codice_errore: 'E-FLOW-02 Basso flusso / lettura instabile',
        titolo_breve: 'Controllo sporco sul flussostato magnetico post-filtro',
        descrizione_passi: JSON.stringify([
          'Se dopo la pulizia del filtro F-01 il segnale E-FLOW-02 resta intermittente, verifica visivamente il vetrino spia del flussostato.',
          'Controlla che il cavo del sensore di flusso non tocchi le tubazioni calde di mandata.',
          'Esegui uno spurgo rapido di 5 secondi sul ramo secondario e verifica la stabilità dei L/min sul PLC.',
        ]),
        livello_rischio: 'basso',
        origine: 'esperto',
        success_count: 2,
        fail_count: 0,
        validata_da_esperto: 0,
        stato_validazione: 'in_attesa',
        autore_nome: 'Luca Ferri (Proposta Operatore)',
      },

      // --- Dispositivo 5: Stampante 3D Laboratorio — CoreX Pro ---
      {
        id: 16,
        device_id: 5,
        sintomo_o_codice_errore: 'Ugello ostruito / mancata estrusione',
        titolo_breve: 'Procedura Cold Pull e pulizia ugello 0,4 mm',
        descrizione_passi: JSON.stringify([
          'Dal touchscreen seleziona Prepara -> Preriscalda Hotend a 220°C e attendi il raggiungimento della temperatura.',
          "Scarica il filamento attuale e inserisci delicatamente l'ago calibrato da 0,4 mm nella punta dell'ugello per 3-4 volte.",
          'Inserisci manualmente uno spezzone di filamento PLA chiaro finché estrude leggermente, quindi imposta raffreddamento hotend a 95°C.',
          "Raggiunti i 95°C, afferra saldamente il filamento sopra l'estrusore ed esegui una trazione decisa verso l'alto (Cold Pull) per estrarre i residui carbonizzati.",
          'Ricarica il filamento di lavoro e lancia un test di estrusione di 30 mm.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 11,
        fail_count: 2,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet CoreX Lab',
      },
      {
        id: 17,
        device_id: 5,
        sintomo_o_codice_errore: 'Mancata adesione piano / distacco primo layer',
        titolo_breve: 'Sgrassaggio piastra PEI con IPA e calibrazione fine Z-Offset',
        descrizione_passi: JSON.stringify([
          'Rimuovi la piastra magnetica PEI a piatto freddo (< 40°C) e puliscila con panno in microfibra e alcool isopropilico (IPA 99%) per eliminare impronte digitali.',
          'Riposiziona la piastra allineandola ai perni posteriori ed esegui Calibrazione -> Auto-Bed Leveling (Mesh 9x9).',
          'Avvia la stampa di prova del primo layer e, se le linee appaiono separate, abbassa lo Z-Offset dal menu Live-Adjust a passi di -0,02 mm fino ad ottenere uno strato uniforme.',
          'Per PETG assicurati che il piano sia impostato ad almeno 75-80°C con ventola spenta sul primo strato.',
        ]),
        livello_rischio: 'basso',
        origine: 'esperto',
        success_count: 8,
        fail_count: 1,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Ing. Elena De Luca (Tecnico Senior)',
      },
      {
        id: 18,
        device_id: 5,
        sintomo_o_codice_errore: 'Errori calibrazione assi / layer shifting',
        titolo_breve: 'Controllo tensione cinghie CoreXY e homing assi',
        descrizione_passi: JSON.stringify([
          'Verifica a stampante spenta che non vi siano residui di filamento sulle guide lineari X/Y o attorno ai finecorsa.',
          'Controlla con una leggera pressione delle dita che le due cinghie superiori CoreXY abbiano la stessa tensione elastica.',
          'Riaccendi la macchina e avvia dal menu Strumenti -> Calibrazione Assi & Input Shaper.',
          'Esegui il cubo di calibrazione 20x20 mm per verificare la perpendicolarità degli assi.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 5,
        fail_count: 1,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet CoreX Lab',
      },
      {
        id: 19,
        device_id: 5,
        sintomo_o_codice_errore: 'Fili sottili (stringing) su stampe PETG',
        titolo_breve: 'Essiccazione bobina PETG 4h a 65°C e aumento retrazione',
        descrizione_passi: JSON.stringify([
          "Se il PETG scoppietta durante l'estrusione ha assorbito umidità: inserisci la bobina nell'essiccatore di laboratorio a 65°C per 4 ore.",
          'Nel profilo slicer verifica la retrazione a 1,2 mm (40 mm/s) e riduci la temperatura ugello di 5°C (da 240°C a 235°C).',
        ]),
        livello_rischio: 'basso',
        origine: 'esperto',
        success_count: 1,
        fail_count: 0,
        validata_da_esperto: 0,
        stato_validazione: 'in_attesa',
        autore_nome: 'Luca Ferri (Proposta Operatore)',
      },

      // --- Dispositivo 6: Lavastoviglie EcoDish 14 (Catalogo Domestico) ---
      {
        id: 20,
        device_id: 6,
        sintomo_o_codice_errore: 'Errore E24 / Non scarica acqua',
        titolo_breve: 'Pulizia microfiltro sul fondo e controllo braccio irroratore',
        descrizione_passi: JSON.stringify([
          'Spegni la lavastoviglie e rimuovi il cestello inferiore per accedere al fondo vasca.',
          'Ruota in senso antiorario il microfiltro cilindrico centrale, estrailo e lavalo bene sotto acqua calda con una spazzolina morbida.',
          'Controlla che nel pozzetto sotto il filtro non vi siano semi di limone o vetri, quindi reinserisci il filtro ruotandolo fino allo scatto.',
          'Avvia un ciclo di risciacquo breve di 15 minuti per verificare lo scarico.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 10,
        fail_count: 1,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet EcoDish',
      },
      // --- Dispositivo 7: Caldaia EcoHeat 24kW (Catalogo Domestico) ---
      {
        id: 21,
        device_id: 7,
        sintomo_o_codice_errore: 'Errore F22 / Pressione impianto bassa',
        titolo_breve: 'Ripristino pressione acqua impianto a 1,2 bar e reset caldaia',
        descrizione_passi: JSON.stringify([
          'Verifica a termosifoni freddi che la lancetta del manometro frontale sia scesa sotto 0,8 bar.',
          'Individua il rubinetto blu di riempimento sotto la caldaia e aprilo lentamente in senso antiorario.',
          'Osserva il manometro salire gradualmente fino a 1,2 bar (non superare 1,5 bar), quindi richiudi saldamente il rubinetto blu.',
          'Tieni premuto il tasto RESET per 3 secondi finché scompare il codice F22.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 13,
        fail_count: 1,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet EcoHeat',
      },
      {
        id: 22,
        device_id: 7,
        sintomo_o_codice_errore: 'Odore di gas / blocco fiamma persistente',
        titolo_breve: 'Sospetta fuga di gas o anomalia camera di combustione',
        descrizione_passi: JSON.stringify([
          'Intervento bloccato per rischio gas: chiudere valvola gas e chiamare tecnico certificato.',
        ]),
        livello_rischio: 'alto_assistenza',
        origine: 'ufficiale_datasheet',
        success_count: 0,
        fail_count: 0,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet EcoHeat',
      },
      // --- Dispositivo 8: Forno ThermoChef 70L (Catalogo Domestico) ---
      {
        id: 23,
        device_id: 8,
        sintomo_o_codice_errore: 'Non scalda / display lampeggiante 00:00',
        titolo_breve: 'Impostazione orologio post-blackout e sblocco sicurezza bambini',
        descrizione_passi: JSON.stringify([
          'Dopo un calo di corrente il forno entra in blocco preventivo con display lampeggiante 00:00: tieni premuti insieme i tasti + e - per 3 secondi.',
          "Imposta l'ora corrente con i tasti + e - e attendi 5 secondi per la conferma automatica.",
          "Se sul display appare l'icona del lucchetto, tieni premuto il tasto Chiave/Orologio per 4 secondi per disattivare il blocco bambini.",
          'Seleziona Cottura Ventilata 180°C e verifica accensione spia arancione resistenza.',
        ]),
        livello_rischio: 'basso',
        origine: 'ufficiale_datasheet',
        success_count: 8,
        fail_count: 0,
        validata_da_esperto: 1,
        stato_validazione: 'approvata',
        autore_nome: 'Datasheet ThermoChef',
      },
    ];
    for (const s of solutions) insertSolution.run(s);

    // 5. Storico iniziale (8 record realistici) per Dashboard Impatto subito leggibile
    const logs = [
      {
        device_id: 1,
        user_id: 1,
        solution_id: 1,
        sintomo_segnalato: 'Scarico bloccato / Errore E20',
        esito: 'risolto',
        note_utente: 'Trovata una moneta da 20 centesimi incastrata nel filtro, ripartita subito!',
        durata_secondi: 215,
        timestamp: '2026-12-16 18:20:00',
      },
      {
        device_id: 2,
        user_id: 1,
        solution_id: 5,
        sintomo_segnalato: 'Temperatura troppo alta nel vano frigo',
        esito: 'risolto',
        note_utente: 'Una scatola bloccava la bocchetta No-Frost posteriore, ora è tornato a 4°C.',
        durata_secondi: 145,
        timestamp: '2026-12-18 11:05:00',
      },
      {
        device_id: 3,
        user_id: 1,
        solution_id: 8,
        sintomo_segnalato: 'Nessun segnale HDMI dopo temporale',
        esito: 'risolto',
        note_utente: 'Il power cycle di 60 secondi ha ripristinato subito HDMI 1.',
        durata_secondi: 110,
        timestamp: '2026-12-19 21:15:00',
      },
      {
        device_id: 1,
        user_id: 1,
        solution_id: 4,
        sintomo_segnalato: "Perdita d'acqua dal motore durante la centrifuga",
        esito: 'inviato_assistenza',
        note_utente: 'Blocco sicurezza automatico: inviato riepilogo al centro assistenza AquaClean.',
        durata_secondi: 65,
        timestamp: '2026-12-20 09:40:00',
      },
      {
        device_id: 4,
        user_id: 2,
        solution_id: 12,
        sintomo_segnalato: 'E-TEMP-01 Sovratemperatura circuito raffreddamento (83°C)',
        esito: 'risolto',
        note_utente: "Spurgata sacca d'aria testa pompa e serrato connettore PT100: T scesa a 54°C.",
        durata_secondi: 190,
        timestamp: '2026-12-17 08:45:00',
      },
      {
        device_id: 4,
        user_id: 2,
        solution_id: 13,
        sintomo_segnalato: 'E-FLOW-02 Basso flusso rilevato dal PLC (14 L/min)',
        esito: 'risolto',
        note_utente: 'Cartuccia filtro a Y F-01 molto intasata, portata tornata a 34 L/min dopo pulizia.',
        durata_secondi: 280,
        timestamp: '2026-12-19 14:30:00',
      },
      {
        device_id: 5,
        user_id: 2,
        solution_id: 17,
        sintomo_segnalato: 'Mancata adesione piano stampa prototipo PETG',
        esito: 'risolto',
        note_utente: 'Pulizia IPA + Z-Offset -0,04 mm secondo dritta senior: stampa perfetta.',
        durata_secondi: 165,
        timestamp: '2026-12-20 16:10:00',
      },
      {
        device_id: 4,
        user_id: 2,
        solution_id: 14,
        sintomo_segnalato: 'E-EL-09 Anomalia quadro elettrico 400V su inverter pompa',
        esito: 'inviato_assistenza',
        note_utente: 'Procedura LOTO applicata e ticket inoltrato a squadra elettrica PES/PAV.',
        durata_secondi: 75,
        timestamp: '2026-12-21 10:15:00',
      },
    ];
    for (const log of logs) insertLog.run(log);

    // 6. Messaggi interni iniziali per rendere viva subito la casella di posta interna
    const insertMessage = db.prepare(`
      INSERT INTO internal_messages (sender_id, recipient_id, oggetto, corpo, device_id, letto, created_at)
      VALUES (@sender_id, @recipient_id, @oggetto, @corpo, @device_id, @letto, @created_at)
    `);
    const messages = [
      {
        sender_id: 4,
        recipient_id: 1,
        oggetto: 'Benvenuto su TechMate Casa — Catalogo aggiornato!',
        corpo:
          'Ciao Marco, abbiamo appena caricato nel Catalogo Domestico anche la Lavastoviglie EcoDish 14, la Caldaia EcoHeat 24kW e il Forno ThermoChef 70L. Se ti serve aggiungere un altro elettrodomestico rispondi pure a questo messaggio!',
        device_id: null,
        letto: 0,
        created_at: '2026-12-21 09:30:00',
      },
      {
        sender_id: 2,
        recipient_id: 3,
        oggetto: 'Richiesta verifica procedura flussostato Pompa C-01',
        corpo:
          'Ciao Elena, ho inserito una proposta sul controllo del flussostato magnetico post-filtro per E-FLOW-02. Quando hai un minuto riesci a validarla nel Pannello Esperto?',
        device_id: 4,
        letto: 0,
        created_at: '2026-12-21 11:20:00',
      },
      {
        sender_id: 3,
        recipient_id: 2,
        oggetto: 'Dritta PT100 su Pompa C-01 aggiornata',
        corpo:
          'Ciao Luca, ho pubblicato la procedura validata per lo spurgo testa pompa e serraggio connettore M12 PT100 in caso di allarme E-TEMP-01. Fammi sapere al prossimo turno!',
        device_id: 4,
        letto: 0,
        created_at: '2026-12-21 14:15:00',
      },
      {
        sender_id: 1,
        recipient_id: 4,
        oggetto: 'Richiesta aggiunta Asciugatrice al catalogo',
        corpo:
          'Salve Admin, sarebbe possibile aggiungere al catalogo TechMate Casa anche una asciugatrice a pompa di calore? Grazie!',
        device_id: null,
        letto: 0,
        created_at: '2026-12-22 08:45:00',
      },
    ];
    for (const m of messages) insertMessage.run(m);
  });

  seedTransaction();

  // Genera fisicamente i PNG dei QR Code per tutti i dispositivi seed
  const allDevices = db.prepare('SELECT id FROM devices').all();
  const updateQr = db.prepare('UPDATE devices SET qr_code_path = ? WHERE id = ?');
  for (const d of allDevices) {
    const qr = await generateDeviceQr(d.id);
    updateQr.run(qr.qrCodePath, d.id);
  }

  return { seeded: true, devicesCount: allDevices.length };
}

module.exports = {
  seedDatabaseIfEmpty,
};
