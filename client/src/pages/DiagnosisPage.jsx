import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Mic,
  MicOff,
  Send,
  QrCode,
  FileText,
  Wrench,
  BookOpen,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Sparkles,
  Users,
  AlertTriangle,
  ThumbsUp,
  RotateCcw,
  HardHat,
} from 'lucide-react';
import { apiGet, apiPatch, apiPost } from '../api/client';
import { useApp } from '../context/AppContext';
import QRModal from '../components/QRModal';
import DatasheetViewerModal from '../components/DatasheetViewerModal';
import SafetyLockBanner from '../components/SafetyLockBanner';
import AssistanceReportModal from '../components/AssistanceReportModal';
import CommunitySolutionModal from '../components/CommunitySolutionModal';
import OperatorProposalModal from '../components/OperatorProposalModal';

const HOW_TO_CHIPS = [
  'Guida avvio rapido e utilizzo',
  'Manutenzione ordinaria consigliata',
  'Parametri e impostazioni ottimali',
  'Codici errore principali',
];

export default function DiagnosisPage() {
  const { deviceId } = useParams();
  const [searchParams] = useSearchParams();
  const {
    ambito,
    organizationName,
    currentUser,
    syncModeFromDevice,
    refreshAlerts,
  } = useApp();

  const [device, setDevice] = useState(null);
  const [datasheets, setDatasheets] = useState([]);
  const [quickSymptoms, setQuickSymptoms] = useState([]);
  const [deviceAlerts, setDeviceAlerts] = useState([]);
  const [loadingDevice, setLoadingDevice] = useState(true);
  const [pageError, setPageError] = useState('');

  // Tab: 'diagnosi' | 'come_si_usa'
  const [activeTab, setActiveTab] = useState('diagnosi');

  // Input diagnosi + Web Speech API
  const [queryInput, setQueryInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [diagnosisResult, setDiagnosisResult] = useState(null);
  const [currentSolutionIdx, setCurrentSolutionIdx] = useState(0);
  const [checkedSteps, setCheckedSteps] = useState({});
  const [attemptedSolutions, setAttemptedSolutions] = useState([]);
  const [exhaustedSolutions, setExhaustedSolutions] = useState(false);

  // Stato feedback loop ("Sì, ha funzionato!")
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [resolvedBanner, setResolvedBanner] = useState(null); // { logId, solutionTitle }
  const [userNote, setUserNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  // Stato "Come si usa?"
  const [howToInput, setHowToInput] = useState('');
  const [howToLoading, setHowToLoading] = useState(false);
  const [howToResult, setHowToResult] = useState(null);

  // Modali
  const [showQr, setShowQr] = useState(false);
  const [showDatasheet, setShowDatasheet] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [assistanceLogId, setAssistanceLogId] = useState(null);
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  const [showOperatorModal, setShowOperatorModal] = useState(false);
  const [communityToast, setCommunityToast] = useState('');

  // Voce (Web Speech API con fallback graceful)
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const recognitionRef = useRef(null);
  const diagnosisStartRef = useRef(Date.now());
  const autoRunDoneRef = useRef(false);

  const SpeechRecognitionAPI =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const loadDevice = useCallback(async () => {
    setLoadingDevice(true);
    setPageError('');
    try {
      const data = await apiGet(`/api/devices/${deviceId}`);
      setDevice(data.device);
      setDatasheets(data.datasheets || []);
      setQuickSymptoms(data.quick_symptoms || []);
      setDeviceAlerts(data.active_alerts || []);
      syncModeFromDevice(data.device);
    } catch (err) {
      setPageError(err.message || 'Impossibile caricare il dispositivo.');
    } finally {
      setLoadingDevice(false);
    }
  }, [deviceId, syncModeFromDevice]);

  useEffect(() => {
    autoRunDoneRef.current = false;
    setDiagnosisResult(null);
    setResolvedBanner(null);
    setAttemptedSolutions([]);
    setExhaustedSolutions(false);
    setHowToResult(null);
    loadDevice();
  }, [loadDevice]);

  const executeDiagnosis = useCallback(
    async (symptomText) => {
      if (!device) return;
      const clean = String(symptomText || '').trim();
      setQueryInput(clean);
      setAnalyzing(true);
      setPageError('');
      setResolvedBanner(null);
      setNoteSaved(false);
      setUserNote('');
      setCurrentSolutionIdx(0);
      setCheckedSteps({});
      setAttemptedSolutions([]);
      setExhaustedSolutions(false);
      diagnosisStartRef.current = Date.now();

      try {
        const res = await apiPost('/api/diagnosis/query', {
          device_id: device.id,
          sintomo: clean,
        });
        setDiagnosisResult(res);
      } catch (err) {
        setPageError(err.message || 'Errore durante la diagnosi.');
      } finally {
        setAnalyzing(false);
      }
    },
    [device]
  );

  // Auto-esegue la diagnosi se arrivati da un Banner Allarme PLC (?code=E-TEMP-01)
  useEffect(() => {
    if (!device || autoRunDoneRef.current) return;
    const urlCode = searchParams.get('code');
    if (urlCode) {
      autoRunDoneRef.current = true;
      setActiveTab('diagnosi');
      executeDiagnosis(urlCode);
    }
  }, [device, searchParams, executeDiagnosis]);

  // Carica automaticamente la guida "Come si usa?" quando l'utente apre quella tab
  const runHowToQuery = useCallback(
    async (questionText = '') => {
      if (!device) return;
      setHowToLoading(true);
      try {
        const res = await apiPost('/api/diagnosis/how-to-use', {
          device_id: device.id,
          domanda: questionText,
        });
        setHowToResult(res);
      } catch (err) {
        setPageError(err.message);
      } finally {
        setHowToLoading(false);
      }
    },
    [device]
  );

  useEffect(() => {
    if (activeTab === 'come_si_usa' && device && !howToResult && !howToLoading) {
      runHowToQuery('');
    }
  }, [activeTab, device, howToResult, howToLoading, runHowToQuery]);

  // Gestione Input Vocale (Web Speech API)
  function toggleVoiceInput() {
    setVoiceNotice('');
    if (!SpeechRecognitionAPI) {
      setVoiceNotice(
        'Input vocale non supportato da questo browser. Puoi scrivere il problema o usare i pulsanti rapidi.'
      );
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'it-IT';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setListening(true);
      recognition.onend = () => setListening(false);
      recognition.onerror = (event) => {
        setListening(false);
        setVoiceNotice(
          event.error === 'not-allowed'
            ? 'Permesso microfono negato dal browser.'
            : 'Dettatura vocale interrotta. Puoi digitare o selezionare un sintomo rapido.'
        );
      };
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setQueryInput(transcript);
          executeDiagnosis(transcript);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setVoiceNotice('Microfono non disponibile in questo ambiente.');
    }
  }

  const getElapsedSeconds = () =>
    Math.max(5, Math.round((Date.now() - diagnosisStartRef.current) / 1000));

  const solutionsList = diagnosisResult?.solutions || [];
  const activeSolution = solutionsList[currentSolutionIdx] || null;

  // ✅ Loop: "Sì, ha funzionato!"
  async function handleWorked() {
    if (!device || !activeSolution) return;
    setSubmittingFeedback(true);
    try {
      const res = await apiPost('/api/diagnosis/feedback', {
        device_id: device.id,
        user_id: currentUser?.id,
        solution_id: activeSolution.id,
        sintomo_segnalato: queryInput || activeSolution.sintomo_o_codice_errore,
        esito: 'risolto',
        note_utente: '',
        durata_secondi: getElapsedSeconds(),
      });

      setDevice(res.device);
      setDeviceAlerts([]);
      refreshAlerts();

      // Aggiorna i contatori live della soluzione visualizzata
      if (res.solution) {
        setDiagnosisResult((prev) =>
          prev
            ? {
                ...prev,
                solutions: prev.solutions.map((s) =>
                  s.id === res.solution.id ? res.solution : s
                ),
              }
            : prev
        );
      }

      setResolvedBanner({
        logId: res.log.id,
        solutionTitle: activeSolution.titolo_breve,
        newSuccessCount: res.solution?.success_count,
      });
    } catch (err) {
      setPageError(err.message);
    } finally {
      setSubmittingFeedback(false);
    }
  }

  async function handleSaveUserNote(e) {
    e.preventDefault();
    if (!resolvedBanner?.logId || !userNote.trim()) return;
    try {
      await apiPatch(`/api/diagnosis/feedback/${resolvedBanner.logId}/note`, {
        note_utente: userNote.trim(),
      });
      setNoteSaved(true);
    } catch (err) {
      setPageError(err.message);
    }
  }

  // ❌ Loop: "No, prova un'altra procedura"
  async function handleDidNotWork() {
    if (!device || !activeSolution) return;
    setSubmittingFeedback(true);
    try {
      const res = await apiPost('/api/diagnosis/feedback', {
        device_id: device.id,
        user_id: currentUser?.id,
        solution_id: activeSolution.id,
        sintomo_segnalato: queryInput || activeSolution.sintomo_o_codice_errore,
        esito: 'non_risolto',
        note_utente: 'Procedura non risolutiva, passaggio alla successiva.',
        durata_secondi: getElapsedSeconds(),
      });

      if (res.solution) {
        setDiagnosisResult((prev) =>
          prev
            ? {
                ...prev,
                solutions: prev.solutions.map((s) =>
                  s.id === res.solution.id ? res.solution : s
                ),
              }
            : prev
        );
      }

      setAttemptedSolutions((prev) => [...prev, activeSolution]);
      setCheckedSteps({});

      if (currentSolutionIdx + 1 < solutionsList.length) {
        setCurrentSolutionIdx((idx) => idx + 1);
      } else {
        setExhaustedSolutions(true);
      }
    } catch (err) {
      setPageError(err.message);
    } finally {
      setSubmittingFeedback(false);
    }
  }

  // 🛠️ Loop: "Richiedi assistenza" (sia da procedura normale sia da blocco alto_assistenza)
  async function handleRequestAssistance() {
    if (!device) return;
    setSubmittingFeedback(true);
    setAssistanceLogId(null);
    try {
      const res = await apiPost('/api/diagnosis/feedback', {
        device_id: device.id,
        solution_id:
          diagnosisResult?.blocked_reference?.id || activeSolution?.id || null,
        sintomo_segnalato: queryInput || 'Richiesta assistenza tecnica',
        esito: 'inviato_assistenza',
        note_utente: diagnosisResult?.safety_blocked
          ? `Blocco sicurezza deterministico: ${diagnosisResult.safety?.reason || ''}`
          : `Inviato in assistenza dopo ${attemptedSolutions.length} procedure provate.`,
        durata_secondi: getElapsedSeconds(),
      });
      setAssistanceLogId(res?.log?.id || null);
      setShowReportModal(true);
    } catch (err) {
      setPageError(err.message);
      setShowReportModal(true);
    } finally {
      setSubmittingFeedback(false);
    }
  }

  function renderTrustBadge(sol) {
    if (sol.trust_badge === 'ufficiale_datasheet') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          Ufficiale (Datasheet)
        </span>
      );
    }
    if (sol.trust_badge === 'esperto') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-blue-100 text-blue-800 border border-blue-300">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
          Validata da Esperto
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
        {sol.trust_label}
      </span>
    );
  }

  if (loadingDevice) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
        Caricamento scheda dispositivo e motore di diagnosi...
      </div>
    );
  }

  if (!device) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3">
        <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
        <p className="font-bold text-slate-900">
          {pageError || 'Dispositivo non trovato.'}
        </p>
        <Link
          to="/dispositivi"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Torna all&apos;elenco dispositivi
        </Link>
      </div>
    );
  }

  const isDomestico = device.ambito === 'domestico';

  return (
    <div className="space-y-5">
      {/* Header Dispositivo + Azioni Rapide */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <Link
              to="/dispositivi"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Torna a {isDomestico ? 'Dispositivi Casa' : 'Macchinari Aziendali'}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                {device.nickname ? `${device.nickname} (${device.nome})` : device.nome}
              </h1>
              {device.stato_corrente === 'allarme' ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-red-100 text-red-700 border border-red-300 animate-pulse">
                  ALLARME ATTIVO
                </span>
              ) : device.stato_corrente === 'pre_allarme' ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  PRE-ALLARME
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Operativo
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 font-mono">
              {device.marca} • {device.modello} • {device.categoria} • ID #{device.id}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQr(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
            >
              <QrCode className="w-4 h-4" />
              QR Code
            </button>
            <button
              type="button"
              onClick={() => setShowDatasheet(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
            >
              <FileText className="w-4 h-4" />
              Datasheet ({datasheets.length})
            </button>
          </div>
        </div>

        {/* Allerta sensore/PLC specifica per questo macchinario */}
        {deviceAlerts.length > 0 && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs sm:text-sm text-red-900">
              <strong className="font-mono">{deviceAlerts[0].codice_errore}</strong>
              {deviceAlerts[0].valore_sensore && (
                <span className="ml-1.5 font-mono px-1.5 py-0.5 rounded bg-red-200/70 font-bold">
                  {deviceAlerts[0].valore_sensore}
                </span>
              )}{' '}
              — {deviceAlerts[0].messaggio}
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('diagnosi');
                executeDiagnosis(deviceAlerts[0].codice_errore);
              }}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 shrink-0"
            >
              Diagnostica allarme
            </button>
          </div>
        )}

        {/* Switch Tab: Diagnosi Guasto vs Come si usa? */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab('diagnosi')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold border transition-all ${
              activeTab === 'diagnosi'
                ? isDomestico
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Wrench className="w-4 h-4" />
            Diagnosi Guidata
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('come_si_usa')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold border transition-all ${
              activeTab === 'come_si_usa'
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Come si usa?
          </button>
        </div>
      </div>

      {pageError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {pageError}
        </div>
      )}

      {communityToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold flex items-center justify-between gap-2">
          <span>{communityToast}</span>
          <button
            type="button"
            onClick={() => setCommunityToast('')}
            className="text-xs underline"
          >
            Chiudi
          </button>
        </div>
      )}

      {/* ================= TAB 1: DIAGNOSI GUIDATA ================= */}
      {activeTab === 'diagnosi' && (
        <div className="space-y-5">
          {/* Box Input Multi-modale (Testo + Voce + Chip Rapidi) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
            <div>
              <h2 className="font-bold text-slate-900 text-base">
                Descrivi il problema o seleziona un sintomo / codice errore
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Puoi scrivere liberamente, dettare a voce o toccare uno dei codici frequenti del dispositivo.
              </p>
            </div>

            {/* Form testo + microfono */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeDiagnosis(queryInput);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder={
                    isDomestico
                      ? 'es. Scarico bloccato, errore E20, temperatura troppo alta...'
                      : 'es. E-TEMP-01, E-FLOW-02, ugello ostruito, quadro elettrico...'
                  }
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`p-3 rounded-xl border shrink-0 transition-colors ${
                    listening
                      ? 'bg-red-600 text-white border-red-600 animate-pulse'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                  title={
                    SpeechRecognitionAPI
                      ? 'Dettatura vocale (italiano)'
                      : 'Input vocale non supportato su questo browser'
                  }
                >
                  {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={analyzing}
                className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-white font-bold text-sm shadow-sm transition-colors disabled:opacity-60 ${
                  isDomestico
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <Send className="w-4 h-4" />
                {analyzing ? 'Analisi...' : 'Analizza guasto'}
              </button>
            </form>

            {listening && (
              <p className="text-xs font-semibold text-red-600 animate-pulse">
                🎙️ In ascolto... parla chiaramente in italiano per descrivere il guasto.
              </p>
            )}
            {voiceNotice && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
                {voiceNotice}
              </p>
            )}

            {/* Pulsanti Rapidi Sintomi / Codici Errore */}
            {quickSymptoms.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Sintomi e codici errore rapidi per questo dispositivo:
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickSymptoms.map((item) => {
                    const isHighRisk = item.livello_rischio === 'alto_assistenza';
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => executeDiagnosis(item.label)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-left ${
                          isHighRisk
                            ? 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-blue-50 hover:border-blue-300'
                        }`}
                      >
                        {isHighRisk && <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Risultati della Diagnosi */}
          {diagnosisResult && (
            <div className="space-y-5">
              {/* Risposta dell'assistente */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-start gap-3 shadow-sm">
                <div className="p-2 rounded-xl bg-white/10 shrink-0">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-300">Assistente TechMate</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300">
                      {diagnosisResult.assistant?.engineLabel}
                    </span>
                  </div>
                  <p className="text-sm text-white/95 leading-relaxed">
                    {diagnosisResult.assistant?.message}
                  </p>
                </div>
              </div>

              {/* CASO A: BLOCCO SICUREZZA DETERMINISTICO (ALTO RISCHIO) */}
              {diagnosisResult.safety_blocked ? (
                <SafetyLockBanner
                  safety={diagnosisResult.safety}
                  blockedReference={diagnosisResult.blocked_reference}
                  onGenerateReport={handleRequestAssistance}
                />
              ) : resolvedBanner ? (
                /* CASO B: PROBLEMA RISOLTO ("Sì, ha funzionato!") */
                <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-6 space-y-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-2xl bg-emerald-600 text-white shrink-0">
                      <ThumbsUp className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-xl font-extrabold text-emerald-950">
                        Ottimo! Guasto risolto senza assistenza
                      </h3>
                      <p className="text-sm text-emerald-900 mt-1">
                        Abbiamo registrato il successo della procedura{' '}
                        <strong>&quot;{resolvedBanner.solutionTitle}&quot;</strong> nel database
                        (contatore successi aggiornato a{' '}
                        <strong>{resolvedBanner.newSuccessCount}</strong>) e ripristinato lo stato
                        del dispositivo su <strong>Operativo (OK)</strong>.
                      </p>
                    </div>
                  </div>

                  {!noteSaved ? (
                    <form
                      onSubmit={handleSaveUserNote}
                      className="bg-white rounded-xl border border-emerald-200 p-4 space-y-2.5"
                    >
                      <label className="block text-xs font-bold text-slate-700">
                        Vuoi lasciare una breve nota utile per gli altri utenti / operatori? (opzionale)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={userNote}
                          onChange={(e) => setUserNote(e.target.value)}
                          placeholder="es. Il filtro era molto sporco di calcare, è bastato pulirlo 2 minuti..."
                          className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                        >
                          Salva nota
                        </button>
                      </div>
                    </form>
                  ) : (
                    <p className="text-sm font-bold text-emerald-800 bg-white px-4 py-3 rounded-xl border border-emerald-200">
                      ✅ Nota salvata nello storico interventi! Grazie per aver arricchito la memoria condivisa.
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResolvedBanner(null);
                        setDiagnosisResult(null);
                        setQueryInput('');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Nuova diagnosi
                    </button>
                    <Link
                      to="/dashboard"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                    >
                      Vedi impatto su Dashboard
                    </Link>
                  </div>
                </div>
              ) : exhaustedSolutions || solutionsList.length === 0 ? (
                /* CASO C: PROCEDURE SICURE ESAURITE O NON TROVATE */
                <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-extrabold text-lg text-amber-950">
                        {exhaustedSolutions
                          ? 'Tutte le procedure sicure disponibili sono state provate'
                          : 'Nessuna procedura guidata esatta trovata in memoria'}
                      </h3>
                      <p className="text-sm text-amber-900 mt-1">
                        Per evitare danni o rischi inutili, ti consigliamo di generare subito il
                        riepilogo tecnico completo (con le {attemptedSolutions.length} prove già
                        eseguite) per l&apos;assistenza tecnica.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={submittingFeedback}
                      onClick={handleRequestAssistance}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-sm"
                    >
                      <Wrench className="w-4 h-4" />
                      🛠️ Richiedi assistenza e genera report
                    </button>

                    {isDomestico && (
                      <button
                        type="button"
                        onClick={() => setShowCommunityModal(true)}
                        className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white border border-amber-400 text-amber-950 font-bold text-sm hover:bg-amber-100"
                      >
                        <Users className="w-4 h-4" />
                        Hai risolto da solo? Proponi soluzione Community
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* CASO D: PROCEDURA SICURA PROPOSTA CON TRUST SCORE E 3 PULSANTI FEEDBACK */
                activeSolution && (
                  <div className="space-y-4">
                    {/* Indicatore coda procedure ordinate per priorità */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-600">
                        Procedura {currentSolutionIdx + 1} di {solutionsList.length} (ordinate per
                        affidabilità &amp; Trust Score)
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {solutionsList.map((s, idx) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setCurrentSolutionIdx(idx);
                              setCheckedSteps({});
                            }}
                            className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors ${
                              idx === currentSolutionIdx
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            #{idx + 1}{' '}
                            {s.trust_badge === 'ufficiale_datasheet'
                              ? '🟢 Datasheet'
                              : s.trust_badge === 'esperto'
                              ? '🔵 Esperto'
                              : `🟡 Community${
                                  s.success_percent !== null ? ` ${s.success_percent}%` : ''
                                }`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Card Procedura Corrente */}
                    <div className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm overflow-hidden">
                      <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {renderTrustBadge(activeSolution)}
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                                activeSolution.livello_rischio === 'medio'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              Rischio:{' '}
                              {activeSolution.livello_rischio === 'medio' ? 'Medio' : 'Basso'}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-slate-500">
                            {activeSolution.success_count} risolti / {activeSolution.fail_count}{' '}
                            non risolti
                            {activeSolution.success_percent !== null &&
                              ` (${activeSolution.success_percent}%)`}
                          </span>
                        </div>

                        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                          {activeSolution.titolo_breve}
                        </h3>
                        <p className="text-xs text-slate-600">
                          Sintomo associato:{' '}
                          <strong className="text-slate-800">
                            {activeSolution.sintomo_o_codice_errore}
                          </strong>{' '}
                          • Fonte: <strong>{activeSolution.autore_nome}</strong>
                        </p>
                      </div>

                      {/* Passi numerati con checkbox interattive */}
                      <div className="p-5 space-y-3">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Segui i passaggi nell&apos;ordine indicato (spunta man mano che procedi):
                        </p>
                        <ol className="space-y-2.5">
                          {(activeSolution.passi || []).map((step, idx) => {
                            const checked = Boolean(checkedSteps[idx]);
                            return (
                              <li key={idx}>
                                <label
                                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                                    checked
                                      ? 'bg-emerald-50/70 border-emerald-300 text-slate-600 line-through'
                                      : 'bg-slate-50/70 border-slate-200 hover:border-blue-300 text-slate-800'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setCheckedSteps((prev) => ({
                                        ...prev,
                                        [idx]: !prev[idx],
                                      }))
                                    }
                                    className="mt-1 w-4 h-4 rounded accent-emerald-600 shrink-0"
                                  />
                                  <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 no-underline">
                                    {idx + 1}
                                  </span>
                                  <span className="text-sm leading-relaxed">{step}</span>
                                </label>
                              </li>
                            );
                          })}
                        </ol>

                        {/* 3 Pulsanti Grandi del Loop di Apprendimento Continuo */}
                        <div className="pt-4 mt-4 border-t border-slate-200 space-y-2.5">
                          <p className="text-xs font-bold text-slate-700 text-center">
                            Questa procedura ha risolto il problema?
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <button
                              type="button"
                              disabled={submittingFeedback}
                              onClick={handleWorked}
                              className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-sm transition-colors disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-5 h-5" />
                              Sì, ha funzionato!
                            </button>

                            <button
                              type="button"
                              disabled={submittingFeedback}
                              onClick={handleDidNotWork}
                              className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm shadow-sm transition-colors disabled:opacity-60"
                            >
                              <XCircle className="w-5 h-5" />
                              No, prova un&apos;altra
                            </button>

                            <button
                              type="button"
                              disabled={submittingFeedback}
                              onClick={handleRequestAssistance}
                              className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm shadow-sm transition-colors disabled:opacity-60"
                            >
                              <Wrench className="w-4 h-4" />
                              Richiedi assistenza
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Pulsante Community in modalità Casa oppure Proposta Operatore -> Esperto in Azienda */}
                    {isDomestico ? (
                      <div className="flex items-center justify-between flex-wrap gap-2 bg-amber-50/80 border border-amber-200 rounded-2xl px-4 py-3">
                        <p className="text-xs text-amber-950">
                          Hai risolto il guasto su <strong>{device.nome}</strong> con un tuo metodo sicuro?
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowCommunityModal(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Proponi soluzione Community
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between flex-wrap gap-2 bg-blue-50/80 border border-blue-200 rounded-2xl px-4 py-3">
                        <p className="text-xs text-blue-950">
                          Hai individuato una verifica utile sul campo per <strong>{device.nome}</strong>?
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowOperatorModal(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                        >
                          <HardHat className="w-3.5 h-3.5" />
                          Proponi nota all&apos;Esperto
                        </button>
                      </div>
                    )}
                  </div>
                )
              )}

              {/* Estratti dal Datasheet pertinente */}
              {!diagnosisResult.safety_blocked &&
                diagnosisResult.datasheet_excerpts?.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-blue-600" />
                      Riferimenti estratti dal Datasheet ufficiale
                    </h4>
                    <div className="space-y-2.5">
                      {diagnosisResult.datasheet_excerpts.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 space-y-1"
                        >
                          <p className="font-bold text-slate-900 text-xs">
                            {item.titolo_documento}
                          </p>
                          <p className="whitespace-pre-wrap leading-relaxed">{item.excerpt}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: COME SI USA? ================= */}
      {activeTab === 'come_si_usa' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              Come si usa {device.nome}?
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Risposte rapide estratte direttamente dal datasheet tecnico del dispositivo.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runHowToQuery(howToInput);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={howToInput}
              onChange={(e) => setHowToInput(e.target.value)}
              placeholder="Fai una domanda sull'uso (es. temperatura consigliata, manutenzione, HDMI, avvio)..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={howToLoading}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold"
            >
              {howToLoading ? 'Ricerca...' : 'Cerca nel manuale'}
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {HOW_TO_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setHowToInput(chip);
                  runHowToQuery(chip);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
              >
                {chip}
              </button>
            ))}
          </div>

          {howToLoading ? (
            <p className="text-sm text-slate-500 py-4">Consultazione datasheet in corso...</p>
          ) : howToResult ? (
            <div className="space-y-3 pt-2">
              <p className="text-sm font-semibold text-slate-800">{howToResult.answer}</p>
              {howToResult.sections?.length > 0 ? (
                <div className="space-y-3">
                  {howToResult.sections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-blue-700">
                          {sec.titolo_documento}
                        </span>
                        {sec.file_pdf_url && (
                          <a
                            href={sec.file_pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-blue-600 hover:underline"
                          >
                            Apri PDF
                          </a>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-sm text-slate-700 leading-relaxed">
                        {sec.excerpt}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  Nessuna sezione testuale disponibile per questo dispositivo. I datasheet ufficiali vengono caricati dall&apos;Amministratore (o dall&apos;Esperto in modalità Azienda).
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Modali */}
      {showQr && <QRModal device={device} onClose={() => setShowQr(false)} />}

      {showDatasheet && (
        <DatasheetViewerModal
          device={device}
          datasheets={datasheets}
          onClose={() => setShowDatasheet(false)}
        />
      )}

      {showReportModal && (
        <AssistanceReportModal
          device={device}
          ambito={ambito}
          organizationName={organizationName}
          userName={currentUser?.nome}
          symptom={queryInput || diagnosisResult?.blocked_reference?.sintomo_o_codice_errore}
          safetyBlocked={Boolean(diagnosisResult?.safety_blocked)}
          safetyReason={diagnosisResult?.safety?.reason}
          attemptedSolutions={attemptedSolutions}
          logId={assistanceLogId}
          onClose={() => setShowReportModal(false)}
        />
      )}

      {showCommunityModal && (
        <CommunitySolutionModal
          device={device}
          defaultSymptom={queryInput}
          onClose={() => setShowCommunityModal(false)}
          onSaved={(newSol) => {
            setShowCommunityModal(false);
            setCommunityToast(
              `✅ Soluzione "${newSol.titolo_breve}" salvata nella Community! Ora è disponibile per altri utenti.`
            );
            loadDevice();
            if (queryInput) executeDiagnosis(queryInput);
          }}
        />
      )}

      {showOperatorModal && (
        <OperatorProposalModal
          device={device}
          defaultSymptom={queryInput}
          onClose={() => setShowOperatorModal(false)}
          onSubmitted={(proposal) => {
            setShowOperatorModal(false);
            setCommunityToast(
              `✅ Proposta "${proposal.titolo_breve}" inviata al Pannello Esperto in attesa di validazione!`
            );
          }}
        />
      )}
    </div>
  );
}
