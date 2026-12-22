/**
 * Modulo predisposto per la futura integrazione di un modello LLM esterno (Gemini / OpenAI / Ollama).
 *
 * SICUREZZA & CONFIGURAZIONE:
 * - Nessuna chiave API deve MAI essere inserita hardcoded in questo file.
 * - Tutto viene letto dalle variabili d'ambiente in `.env` (vedi `.env.example`):
 *     AI_PROVIDER=gemini | openai | ollama | none
 *     AI_API_KEY=...
 *     AI_MODEL=gemini-2.5-flash
 * - Se AI_API_KEY non è configurata (stato predefinito dell'MVP), il modulo restituisce
 *   un segnale pulito affinché il motore locale deterministico gestisca l'intero flusso.
 * - IMPORTANTE: anche con LLM attivo, il filtro di sicurezza deterministico (`safetyFilter.js`)
 *   viene SEMPRE eseguito prima e non può mai essere scavalcato dal modello.
 */

function getAiConfig() {
  const provider = (process.env.AI_PROVIDER || 'none').trim().toLowerCase();
  const apiKey = (process.env.AI_API_KEY || '').trim();
  const model = (process.env.AI_MODEL || 'gemini-2.5-flash').trim();
  const configured = Boolean(apiKey && provider !== 'none');

  return {
    provider,
    model,
    configured,
    modeLabel: configured
      ? `LLM Esterno (${provider} / ${model})`
      : 'Motore Locale Deterministico + Ricerca Datasheet (Offline Ready)',
  };
}

/**
 * Punto di estensione per arricchire una diagnosi sicura con sintesi linguistica da LLM.
 * Se safetyEvaluation.blocked === true, NON interroga mai il modello per evitare istruzioni fai-da-te.
 */
async function generateAssistantSummary({
  device,
  query,
  safetyEvaluation,
  rankedSolutions,
  datasheetExcerpts,
}) {
  const config = getAiConfig();

  // Barriera inviolabile: in caso di rischio alto, blocca sempre qualsiasi risposta generativa fai-da-te
  if (safetyEvaluation?.blocked) {
    return {
      usedExternalAI: false,
      engineLabel: config.modeLabel,
      message:
        'Blocco di sicurezza attivo: per proteggere utente e dispositivo, le istruzioni fai-da-te sono state disabilitate. Usa il pulsante qui sotto per generare il riepilogo per l\'assistenza.',
    };
  }

  // Fallback predefinito dell'MVP: sintesi deterministica locale (zero costi, zero API key)
  if (!config.configured) {
    if (rankedSolutions.length > 0) {
      const top = rankedSolutions[0];
      return {
        usedExternalAI: false,
        engineLabel: config.modeLabel,
        message: `Ho trovato ${rankedSolutions.length} ${
          rankedSolutions.length === 1 ? 'procedura sicura' : 'procedure sicure'
        } per ${device.nome}. Ti propongo per prima "${top.titolo_breve}" (${top.trust_label}).`,
      };
    }

    if (datasheetExcerpts.length > 0) {
      return {
        usedExternalAI: false,
        engineLabel: config.modeLabel,
        message: `Non ho trovato una procedura salvata per "${query}", ma ho individuato sezioni pertinenti nel datasheet ufficiale di ${device.nome}.`,
      };
    }

    return {
      usedExternalAI: false,
      engineLabel: config.modeLabel,
      message: `Nessuna procedura esatta trovata in memoria per "${query}" su ${device.nome}. Puoi provare con parole chiave più semplici, consultare il datasheet o inviare un riepilogo all'assistenza.`,
    };
  }

  /*
   * ----------------------------------------------------------------------------
   * ESEMPIO DI INTEGRAZIONE FUTURA (es. Google Gemini API o OpenAI Compatible):
   *
   * const prompt = [
   *   `Sei TechMate, assistente tecnico per ${device.nome} (${device.marca} ${device.modello}).`,
   *   `Rispondi in italiano basandoti ESCLUSIVAMENTE sulle procedure validate e sul datasheet forniti.`,
   *   `Sintomo utente: ${query}`,
   *   `Estratti datasheet: ${datasheetExcerpts.map((e) => e.excerpt).join('\n')}`,
   * ].join('\n\n');
   *
   * // Esegui chiamata HTTP verso config.provider usando config.apiKey dal .env
   * ----------------------------------------------------------------------------
   */

  return {
    usedExternalAI: false,
    engineLabel: config.modeLabel,
    message: `Configurazione AI (${config.provider}) rilevata. In questa build MVP rimane attivo il motore locale deterministico verificato.`,
  };
}

module.exports = {
  getAiConfig,
  generateAssistantSummary,
};
