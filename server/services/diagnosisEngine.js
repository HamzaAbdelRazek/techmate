const {
  normalizeText,
  isSolutionHighRisk,
  evaluateDiagnosisSafety,
} = require('./safetyFilter');
const { generateAssistantSummary } = require('./aiService');

// Stop-word italiane comuni per migliorare la precisione del matching locale
const ITALIAN_STOP_WORDS = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una',
  'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra',
  'del', 'dello', 'della', 'dei', 'degli', 'delle', 'al', 'allo', 'alla',
  'nel', 'nello', 'nella', 'sul', 'sullo', 'sulla', 'dal', 'dalla',
  'e', 'ed', 'o', 'od', 'ma', 'se', 'che', 'chi', 'cui', 'non',
  'si', 'mi', 'ti', 'ci', 'vi', 'ho', 'hai', 'ha', 'abbiamo', 'hanno',
  'sono', 'sei', 'e', 'siamo', 'fa', 'fare', 'come', 'cosa', 'quando',
  'dove', 'perche', 'mio', 'mia', 'miei', 'questo', 'questa', 'quello',
  'dopo', 'prima', 'molto', 'poco', 'piu', 'meno', 'tutto', 'tutti',
  'sul', 'nel', 'con', 'senza', 'anche', 'ancora', 'sempre', 'oggi',
]);

/**
 * Estrae token significativi dal testo preservando codici errore come E-TEMP-01, E-EL-09, E20.
 */
function tokenize(text = '') {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  const rawTokens = normalized.match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || [];
  return [...new Set(rawTokens.filter((t) => t.length >= 2 && !ITALIAN_STOP_WORDS.has(t)))];
}

/**
 * Estrae eventuali codici errore tecnici (es. E-TEMP-01, E-FLOW-02, E-EL-09, E20, F22, A01, P04).
 */
function extractErrorCodes(text = '') {
  const normalized = normalizeText(text);
  const matches = normalized.match(/\b(?:[a-z]-[a-z0-9-]+|[a-z]\d{2,3}|err[-_]?\d+)\b/gi) || [];
  return [...new Set(matches.map((m) => m.toLowerCase()))];
}

/**
 * Converte descrizione_passi (JSON array o testo multi-riga) in lista pulita di passi.
 */
function parseSteps(descrizionePassi) {
  if (Array.isArray(descrizionePassi)) {
    return descrizionePassi.map((s) => String(s).trim()).filter(Boolean);
  }
  if (!descrizionePassi) return [];
  const raw = String(descrizionePassi).trim();
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((s) => String(s).trim()).filter(Boolean);
      }
    } catch {
      // Fallback al parsing testuale per riga
    }
  }
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\d+[\).\-\s]+/, '').trim())
    .filter(Boolean);
}

/**
 * Calcola priorità, Trust Score e metadati badge di una soluzione:
 * 1. Ufficiale (Datasheet)
 * 2. Validata da Esperto
 * 3. Suggerita dalla Community (ordinata per success_count / (success_count + fail_count))
 */
function enrichSolution(solution, relevanceScore = 0) {
  const success = Number(solution.success_count) || 0;
  const fail = Number(solution.fail_count) || 0;
  const totalFeedback = success + fail;
  const successRate = totalFeedback > 0 ? success / totalFeedback : null;
  const successPercent = successRate !== null ? Math.round(successRate * 100) : null;

  let priorityTier = 3;
  let trustBadge = 'community';
  let trustLabel =
    successPercent !== null
      ? `Suggerita dalla Community (${successPercent}% successo)`
      : 'Suggerita dalla Community (nuova)';

  if (solution.origine === 'ufficiale_datasheet') {
    priorityTier = 1;
    trustBadge = 'ufficiale_datasheet';
    trustLabel = 'Ufficiale (Datasheet)';
  } else if (solution.origine === 'esperto' && Number(solution.validata_da_esperto) === 1) {
    priorityTier = 2;
    trustBadge = 'esperto';
    trustLabel = 'Validata da Esperto';
  }

  return {
    ...solution,
    passi: parseSteps(solution.descrizione_passi),
    validata_da_esperto: Boolean(solution.validata_da_esperto),
    priority_tier: priorityTier,
    trust_badge: trustBadge,
    trust_label: trustLabel,
    total_feedback: totalFeedback,
    success_rate: successRate,
    success_percent: successPercent,
    relevance_score: Math.round(relevanceScore),
  };
}

/**
 * Calcola il punteggio di pertinenza tra il sintomo segnalato e una soluzione in memoria.
 */
function scoreSolution(solution, queryText, queryTokens, queryCodes) {
  const normQuery = normalizeText(queryText);
  if (!normQuery) return 10;

  const normSymptom = normalizeText(solution.sintomo_o_codice_errore);
  const normTitle = normalizeText(solution.titolo_breve);
  const normSteps = normalizeText(parseSteps(solution.descrizione_passi).join(' '));
  const solutionCodes = extractErrorCodes(`${normSymptom} ${normTitle}`);

  let score = 0;

  // Match esatto su codice errore industriale/elettrodomestico (es. E-TEMP-01, E-EL-09, E20)
  for (const code of queryCodes) {
    if (solutionCodes.includes(code) || normSymptom.includes(code) || normTitle.includes(code)) {
      score += 120;
    }
  }

  // Match diretto di frase/sottostringa su sintomo o titolo
  if (normSymptom && (normSymptom.includes(normQuery) || normQuery.includes(normSymptom))) {
    score += 65;
  }
  if (normTitle && (normTitle.includes(normQuery) || normQuery.includes(normTitle))) {
    score += 45;
  }

  // Sovrapposizione token pesata (sintomo > titolo > passi)
  const symptomTokens = new Set(tokenize(normSymptom));
  const titleTokens = new Set(tokenize(normTitle));
  const stepsTokens = new Set(tokenize(normSteps));

  if (queryTokens.length > 0) {
    let symptomHits = 0;
    let titleHits = 0;
    let stepHits = 0;

    for (const token of queryTokens) {
      if (symptomTokens.has(token) || normSymptom.includes(token)) symptomHits += 1;
      if (titleTokens.has(token) || normTitle.includes(token)) titleHits += 1;
      if (stepsTokens.has(token) || normSteps.includes(token)) stepHits += 1;
    }

    score += (symptomHits / queryTokens.length) * 45;
    score += (titleHits / queryTokens.length) * 30;
    score += (stepHits / queryTokens.length) * 15;
  }

  return score;
}

/**
 * Ricerca estratti pertinenti nei datasheet testuali del dispositivo.
 */
function searchDatasheetExcerpts(datasheets = [], queryText = '', limit = 3) {
  const queryTokens = tokenize(queryText);
  const queryCodes = extractErrorCodes(queryText);
  const results = [];

  for (const ds of datasheets) {
    const rawText = String(ds.testo_estratto || '').trim();
    if (!rawText) continue;

    // Suddivide per blocchi logici/paragrafi
    const chunks = rawText
      .split(/\n{2,}/)
      .map((c) => c.trim())
      .filter((c) => c.length > 15);

    for (const chunk of chunks) {
      const normChunk = normalizeText(chunk);
      let score = 0;

      for (const code of queryCodes) {
        if (normChunk.includes(code)) score += 90;
      }

      if (queryTokens.length > 0) {
        let hits = 0;
        for (const token of queryTokens) {
          if (normChunk.includes(token)) hits += 1;
        }
        score += (hits / queryTokens.length) * 50 + hits * 4;
      } else {
        score = 10;
      }

      if (score > 8) {
        results.push({
          datasheet_id: ds.id,
          titolo_documento: ds.titolo_documento,
          file_pdf_url: ds.file_pdf_url,
          excerpt: chunk,
          score: Math.round(score),
        });
      }
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Motore di diagnosi principale:
 * 1) Applica sempre il filtro di sicurezza deterministico (keyword critiche o alto_assistenza)
 * 2) Se bloccato: zero istruzioni fai-da-te e invito immediato al riepilogo assistenza
 * 3) Se sicuro: restituisce procedure ordinate per priorità (Datasheet -> Esperto -> Community)
 *    e per tasso di successo reale (Trust Score)
 */
async function runDiagnosis({ device, queryText = '', solutions = [], datasheets = [] }) {
  const cleanedQuery = String(queryText || '').trim();
  const queryTokens = tokenize(cleanedQuery);
  const queryCodes = extractErrorCodes(cleanedQuery);

  // Considera solo soluzioni approvate (in ambito domestico o validate in azienda)
  const approvedSolutions = solutions.filter((s) => s.stato_validazione === 'approvata');

  const scoredAll = approvedSolutions.map((sol) => ({
    solution: sol,
    score: scoreSolution(sol, cleanedQuery, queryTokens, queryCodes),
  }));

  scoredAll.sort((a, b) => b.score - a.score);

  const topRaw = scoredAll.length > 0 && scoredAll[0].score >= 18 ? scoredAll[0] : null;
  const highRiskMatch = scoredAll.find(
    (item) => item.score >= 45 && item.solution.livello_rischio === 'alto_assistenza'
  );

  const safetyEvaluation = evaluateDiagnosisSafety({
    queryText: cleanedQuery,
    topSolution: highRiskMatch ? highRiskMatch.solution : topRaw ? topRaw.solution : null,
  });

  // BLOCCO SICUREZZA: nessuna procedura fai-da-te viene esposta al frontend
  if (safetyEvaluation.blocked) {
    const blockedSolutionRef = highRiskMatch?.solution || (topRaw?.solution?.livello_rischio === 'alto_assistenza' ? topRaw.solution : null);
    const assistant = await generateAssistantSummary({
      device,
      query: cleanedQuery,
      safetyEvaluation,
      rankedSolutions: [],
      datasheetExcerpts: [],
    });

    return {
      query: cleanedQuery,
      safety_blocked: true,
      safety: safetyEvaluation,
      blocked_reference: blockedSolutionRef
        ? {
            id: blockedSolutionRef.id,
            sintomo_o_codice_errore: blockedSolutionRef.sintomo_o_codice_errore,
            titolo_breve: blockedSolutionRef.titolo_breve,
            livello_rischio: blockedSolutionRef.livello_rischio,
          }
        : null,
      solutions: [],
      datasheet_excerpts: [],
      assistant,
    };
  }

  // Escludi sempre qualsiasi procedura ad alto rischio dalla coda fai-da-te
  const safeScored = scoredAll.filter((item) => !isSolutionHighRisk(item.solution));

  let candidateItems = [];
  if (!cleanedQuery) {
    candidateItems = safeScored;
  } else {
    const maxScore = safeScored.length > 0 ? safeScored[0].score : 0;
    if (maxScore >= 12) {
      // Seleziona le soluzioni realmente pertinenti al problema espresso
      const minThreshold = Math.max(12, maxScore * 0.42);
      candidateItems = safeScored.filter((item) => item.score >= minThreshold);
    }
  }

  // Ordina rigorosamente per priorità fonte (1: Datasheet -> 2: Esperto -> 3: Community)
  // e poi per tasso di successo (Trust Score), quindi numero successi e pertinenza
  const rankedSolutions = candidateItems
    .map((item) => enrichSolution(item.solution, item.score))
    .sort((a, b) => {
      if (a.priority_tier !== b.priority_tier) {
        return a.priority_tier - b.priority_tier;
      }
      const rateA = a.success_rate !== null ? a.success_rate : -1;
      const rateB = b.success_rate !== null ? b.success_rate : -1;
      if (rateB !== rateA) {
        return rateB - rateA;
      }
      if (b.success_count !== a.success_count) {
        return b.success_count - a.success_count;
      }
      return b.relevance_score - a.relevance_score;
    });

  const datasheetExcerpts = searchDatasheetExcerpts(datasheets, cleanedQuery, 3);
  const assistant = await generateAssistantSummary({
    device,
    query: cleanedQuery,
    safetyEvaluation,
    rankedSolutions,
    datasheetExcerpts,
  });

  return {
    query: cleanedQuery,
    safety_blocked: false,
    safety: safetyEvaluation,
    blocked_reference: null,
    solutions: rankedSolutions,
    datasheet_excerpts: datasheetExcerpts,
    assistant,
  };
}

/**
 * Risponde alla modalità "Come si usa?" consultando i datasheet associati al dispositivo.
 */
function answerHowToUse({ device, question = '', datasheets = [] }) {
  const cleanedQuestion = String(question || '').trim();

  if (!datasheets || datasheets.length === 0) {
    return {
      question: cleanedQuestion || 'Guida rapida all\'uso',
      found: false,
      answer: `Non è ancora presente un datasheet ufficiale caricato per ${device.nome}. L'Amministratore o l'Esperto aziendale può aggiungerlo dal pannello dedicato.`,
      sections: [],
    };
  }

  const searchQuery =
    cleanedQuestion ||
    'guida uso avvio rapido utilizzo quotidiano manutenzione ordinaria parametri nominali impostazioni';

  const excerpts = searchDatasheetExcerpts(datasheets, searchQuery, 4);

  // Se la domanda non ha match precisi, mostra comunque i primi blocchi introduttivi/uso del datasheet
  let finalSections = excerpts;
  if (finalSections.length === 0) {
    finalSections = datasheets
      .filter((d) => d.testo_estratto && d.testo_estratto.trim().length > 0)
      .slice(0, 2)
      .map((d) => ({
        datasheet_id: d.id,
        titolo_documento: d.titolo_documento,
        file_pdf_url: d.file_pdf_url,
        excerpt: d.testo_estratto.split(/\n{2,}/).slice(0, 2).join('\n\n'),
        score: 10,
      }));
  }

  return {
    question: cleanedQuestion || 'Guida rapida all\'uso',
    found: finalSections.length > 0,
    answer:
      finalSections.length > 0
        ? `Ecco le indicazioni estratte dal datasheet ufficiale di ${device.nome} (${device.marca} ${device.modello}):`
        : `Il datasheet di ${device.nome} non contiene testo leggibile per questa richiesta.`,
    sections: finalSections,
  };
}

module.exports = {
  tokenize,
  parseSteps,
  enrichSolution,
  runDiagnosis,
  answerHowToUse,
};
