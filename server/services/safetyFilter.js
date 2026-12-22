/**
 * Filtro di sicurezza deterministico di TechMate.
 *
 * REGOLE INVARIANTI:
 * - Nessuna procedura con livello_rischio = 'alto_assistenza' può mai esporre istruzioni fai-da-te.
 * - Qualsiasi sintomo/richiesta contenente keyword critiche (alta tensione, gas, refrigerante,
 *   quadro elettrico sotto tensione, guasto scheda fisica, perdita motore, fumo, ecc.)
 *   attiva immediatamente il blocco di sicurezza deterministico.
 * - Anche con futura integrazione AI/LLM, questo filtro rimane la barriera prioritaria non aggirabile.
 */

const CRITICAL_RULES = [
  {
    category: 'Rischio Elettrico / Alta Tensione',
    terms: [
      'alta tensione',
      'quadro elettrico sotto tensione',
      'quadro elettrico',
      'sotto tensione',
      '400v',
      '380v',
      'folgorazione',
      'scossa',
      'cortocircuito',
      'corto circuito',
      'arco elettrico',
      'e-el-09',
      'guasto elettrico',
      'dispersione elettrica',
      'cavi scoperti',
      'filo scoperto',
      'inverter guasto',
    ],
    reason:
      'Rilevato potenziale rischio elettrico o intervento su parti/quadri sotto tensione. L\'intervento richiede personale qualificato (PES/PAV o centro assistenza autorizzato).',
  },
  {
    category: 'Gas / Circuito Refrigerante / Pressione',
    terms: [
      'fuga di gas',
      'odore di gas',
      'perdita gas',
      'perdita di gas',
      'perdita refrigerante',
      'gas refrigerante',
      'circuito refrigerante',
      'refrigerante',
      'freon',
      'guasto compressore',
      'compressore frigo',
      'compressore frigorifero',
      'compressore refrigerante',
      'compressore ermetico',
      'compressore bloccato',
      'compressore rotto',
      'gas',
    ],
    reason:
      'Rilevato potenziale rischio legato a gas, circuito refrigerante in pressione o compressore ermetico. Vietato intervenire manualmente.',
  },
  {
    category: 'Fumo / Incendio / Guasto Hardware Critico',
    terms: [
      'fumo',
      'odore di bruciato',
      'bruciato',
      'fiamma',
      'scintille',
      'incendio',
      'guasto scheda fisica',
      'scheda fisica',
      'scheda bruciata',
      'scheda madre',
      'perdita d\'acqua dal motore',
      'perdita acqua dal motore',
      'perdita dal motore',
      'acqua nel motore',
      'motore bruciato',
      'righe permanenti',
      'pannello rotto',
      'danno fisico',
      'schermo crepato',
    ],
    reason:
      'Rilevato danno fisico, surriscaldamento critico o guasto interno su scheda/motore/pannello. Richiesto intervento tecnico qualificato.',
  },
];

// Precauzioni esclusivamente passive (mai istruzioni di riparazione)
const PASSIVE_SAFETY_STEPS = [
  'Interrompi immediatamente qualsiasi tentativo di riparazione fai-da-te e non aprire pannelli o carter.',
  'Solo se possibile in completa sicurezza, scollega l\'alimentazione dall\'interruttore generale o dal sezionatore di emergenza.',
  'In presenza di odore di gas, fumo o perdita di refrigerante, arieggia il locale e allontanati dall\'area.',
  'Genera subito il riepilogo tecnico qui sotto per trasmettere tutti i dettagli al centro assistenza o alla manutenzione certificata.',
];

/**
 * Normalizza testo rimuovendo accenti e caratteri superflui, preservando i trattini dei codici errore.
 */
function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Verifica se un termine compare nel testo normalizzato evitando falsi positivi
 * su parole molto corte come "gas" dentro "gastronomia".
 */
function matchesTerm(normalizedText, rawTerm) {
  const term = normalizeText(rawTerm);
  if (!term) return false;
  if (term.length <= 4 && !term.includes(' ') && !term.includes('-')) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    return regex.test(normalizedText);
  }
  return normalizedText.includes(term);
}

/**
 * Ispeziona una stringa di testo alla ricerca di keyword critiche di sicurezza.
 */
function inspectTextForDanger(text = '') {
  const normalized = normalizeText(text);
  if (!normalized) {
    return {
      isDangerous: false,
      matchedTerms: [],
      categories: [],
      reason: '',
    };
  }

  const matchedTerms = [];
  const categories = new Set();
  const reasons = [];

  for (const rule of CRITICAL_RULES) {
    let ruleHit = false;
    for (const term of rule.terms) {
      if (matchesTerm(normalized, term)) {
        matchedTerms.push(term);
        ruleHit = true;
      }
    }
    if (ruleHit) {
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

/**
 * Controlla se una soluzione in DB va considerata ad alto rischio / bloccata.
 */
function isSolutionHighRisk(solution) {
  if (!solution) return false;
  if (solution.livello_rischio === 'alto_assistenza') return true;
  const combined = `${solution.sintomo_o_codice_errore || ''} ${solution.titolo_breve || ''}`;
  return inspectTextForDanger(combined).isDangerous;
}

/**
 * Valuta complessivamente la sicurezza della diagnosi corrente.
 * Blocca se:
 * 1) L'input dell'utente contiene keyword critiche, OPPURE
 * 2) La soluzione più pertinente trovata ha livello_rischio = 'alto_assistenza'.
 */
function evaluateDiagnosisSafety({ queryText = '', topSolution = null }) {
  const textCheck = inspectTextForDanger(queryText);

  if (textCheck.isDangerous) {
    return {
      blocked: true,
      trigger: 'keyword_critica',
      categories: textCheck.categories,
      matchedTerms: textCheck.matchedTerms,
      reason: textCheck.reason,
      passiveSafetySteps: PASSIVE_SAFETY_STEPS,
    };
  }

  if (topSolution && topSolution.livello_rischio === 'alto_assistenza') {
    return {
      blocked: true,
      trigger: 'livello_rischio_alto_assistenza',
      categories: ['Intervento Classificato Alto Rischio'],
      matchedTerms: [topSolution.sintomo_o_codice_errore],
      reason: `Il guasto "${topSolution.titolo_breve}" è classificato a rischio elevato (alto_assistenza). Per la tua sicurezza, le istruzioni operative fai-da-te sono bloccate.`,
      passiveSafetySteps: PASSIVE_SAFETY_STEPS,
    };
  }

  return {
    blocked: false,
    trigger: null,
    categories: [],
    matchedTerms: [],
    reason: '',
    passiveSafetySteps: [],
  };
}

module.exports = {
  CRITICAL_RULES,
  PASSIVE_SAFETY_STEPS,
  normalizeText,
  inspectTextForDanger,
  isSolutionHighRisk,
  evaluateDiagnosisSafety,
};
