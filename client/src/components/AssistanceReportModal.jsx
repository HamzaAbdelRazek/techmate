import React, { useState } from 'react';
import { X, Printer, Copy, Download, Check, Wrench, Save } from 'lucide-react';
import { apiPatch } from '../api/client';

export default function AssistanceReportModal({
  device,
  ambito,
  organizationName,
  userName,
  symptom,
  safetyBlocked,
  safetyReason,
  attemptedSolutions = [],
  logId = null,
  onClose,
}) {
  const [copied, setCopied] = useState(false);
  const [extraNotes, setExtraNotes] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const timestamp = new Date().toLocaleString('it-IT');

  const persistExtraNotes = async () => {
    if (!logId || !extraNotes.trim() || noteSaved) return;
    setSavingNote(true);
    try {
      const prefix = safetyBlocked
        ? `Blocco sicurezza: ${safetyReason || ''} | `
        : attemptedSolutions.length > 0
        ? `Prove eseguite: ${attemptedSolutions.length} | `
        : '';
      await apiPatch(`/api/diagnosis/feedback/${logId}/note`, {
        note_utente: `${prefix}Note utente: ${extraNotes.trim()}`,
      });
      setNoteSaved(true);
    } catch {
      // Non bloccare stampa/esportazione se il salvataggio opzionale fallisce
    } finally {
      setSavingNote(false);
    }
  };

  const buildPlainTextReport = () => {
    const lines = [
      '======================================================',
      'TECHMATE — RIEPILOGO TECNICO PER ASSISTENZA',
      '======================================================',
      `Data / Ora: ${timestamp}`,
      `Ambito: ${ambito === 'aziendale' ? `Aziendale (${organizationName})` : 'Domestico (TechMate Casa)'}`,
      `Segnalato da: ${userName || 'Utente TechMate'}`,
      '',
      '--- DISPOSITIVO / MACCHINARIO ---',
      `Nome: ${device?.nome || '-'}`,
      `Marca: ${device?.marca || '-'}`,
      `Modello: ${device?.modello || '-'}`,
      `Categoria: ${device?.categoria || '-'}`,
      `ID Sistema: #${device?.id || '-'}`,
      '',
      '--- SINTOMO / CODICE ERRORE SEGNALATO ---',
      symptom || 'Non specificato',
      '',
      '--- STATO SICUREZZA ---',
      safetyBlocked
        ? `BLOCCO SICUREZZA ALTO RISCHIO ATTIVATO: ${safetyReason}`
        : 'Rischio standard — escalation richiesta dopo verifiche guidate.',
      '',
      '--- PROVE GUIDATE GIÀ EFFETTUATE ---',
      ...(attemptedSolutions.length > 0
        ? attemptedSolutions.map(
            (s, i) =>
              `${i + 1}. ${s.titolo_breve} (${s.trust_label}) -> Esito: NON RISOLTO`
          )
        : ['Nessuna procedura fai-da-te eseguita.']),
      '',
      '--- NOTE AGGIUNTIVE OPERATORE / UTENTE ---',
      extraNotes.trim() || 'Nessuna nota aggiuntiva.',
      '======================================================',
    ];
    return lines.join('\n');
  };

  async function handleCopy() {
    await persistExtraNotes();
    try {
      await navigator.clipboard.writeText(buildPlainTextReport());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback silenzioso
    }
  }

  async function handleDownloadTxt() {
    await persistExtraNotes();
    const blob = new Blob([buildPlainTextReport()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `techmate-report-assistenza-dispositivo-${device?.id || '0'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handlePrint() {
    await persistExtraNotes();
    window.print();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="print-only-area bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full my-6 overflow-hidden">
        <div className="no-print px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-red-600" />
            <h3 className="font-bold text-slate-900">Riepilogo Tecnico per Assistenza</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Intestazione stampabile */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-blue-700">
                TechMate • Ticket di Escalation Tecnica
              </p>
              <h4 className="text-xl font-extrabold text-slate-900 mt-0.5">
                {device?.nome}
              </h4>
              <p className="text-xs text-slate-600 font-mono">
                {device?.marca} • {device?.modello} • ID #{device?.id}
              </p>
            </div>
            <div className="text-left sm:text-right text-xs text-slate-500">
              <p className="font-semibold text-slate-700">{timestamp}</p>
              <p>
                {ambito === 'aziendale' ? organizationName : 'TechMate Casa (Domestico)'}
              </p>
              <p>Segnalato da: {userName || 'Utente TechMate'}</p>
            </div>
          </div>

          {/* Sintomo e sicurezza */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Sintomo / Codice Errore
              </p>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {symptom || 'Diagnosi generica'}
              </p>
            </div>
            <div
              className={`p-3.5 rounded-xl border ${
                safetyBlocked
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <p className="text-[11px] font-bold uppercase opacity-75">Stato Sicurezza</p>
              <p className="text-sm font-bold mt-1">
                {safetyBlocked
                  ? 'BLOCCO ALTO RISCHIO (fai-da-te vietato)'
                  : 'Escalation dopo tentativi guidati'}
              </p>
            </div>
          </div>

          {safetyBlocked && safetyReason && (
            <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">
              <strong>Motivo blocco sicurezza:</strong> {safetyReason}
            </p>
          )}

          {/* Prove già effettuate */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
              Prove guidate già effettuate ({attemptedSolutions.length})
            </p>
            {attemptedSolutions.length === 0 ? (
              <p className="text-sm text-slate-500 italic bg-slate-50 p-3 rounded-xl border border-slate-200">
                Nessuna procedura fai-da-te eseguita prima dell&apos;invio in assistenza.
              </p>
            ) : (
              <ul className="space-y-2">
                {attemptedSolutions.map((sol, idx) => (
                  <li
                    key={`${sol.id}-${idx}`}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {idx + 1}. {sol.titolo_breve}
                      </span>
                      <span className="block text-xs text-slate-500">{sol.trust_label}</span>
                    </div>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 shrink-0">
                      Non risolto
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Note opzionali per il tecnico (salvate anche su diagnostics_log) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                Note aggiuntive per il tecnico (salvate nello storico)
              </label>
              {logId && extraNotes.trim() && (
                <button
                  type="button"
                  disabled={savingNote || noteSaved}
                  onClick={persistExtraNotes}
                  className="no-print inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline disabled:text-emerald-700"
                >
                  {noteSaved ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Salvata in DB
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" /> {savingNote ? 'Salvataggio...' : 'Salva nota'}
                    </>
                  )}
                </button>
              )}
            </div>
            <textarea
              rows={2}
              value={extraNotes}
              onChange={(e) => {
                setExtraNotes(e.target.value);
                setNoteSaved(false);
              }}
              placeholder="es. Rumore metallico all'avvio, spia rossa lampeggiante 3 volte, numero di serie..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Azioni esportazione */}
          <div className="no-print flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiato!' : 'Copia testo'}
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold"
            >
              <Download className="w-4 h-4" />
              Scarica .txt
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
            >
              <Printer className="w-4 h-4" />
              Stampa / Salva PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
