import React from 'react';
import { ShieldAlert, FileWarning, OctagonAlert } from 'lucide-react';

export default function SafetyLockBanner({ safety, blockedReference, onGenerateReport }) {
  return (
    <div className="rounded-2xl border-2 border-red-500 bg-red-50 overflow-hidden shadow-md">
      <div className="bg-red-600 text-white px-5 py-3.5 flex items-center gap-3">
        <div className="p-2 rounded-xl bg-white/15 shrink-0">
          <OctagonAlert className="w-6 h-6" />
        </div>
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider bg-red-800/80 px-2 py-0.5 rounded">
            Filtro di Sicurezza Deterministico Attivo
          </span>
          <h3 className="font-extrabold text-base sm:text-lg leading-tight mt-0.5">
            Intervento fai-da-te bloccato — Alto Rischio
          </h3>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <p className="text-sm sm:text-base font-semibold text-red-950 leading-relaxed">
          {safety?.reason ||
            'Il problema segnalato comporta un rischio elevato per la sicurezza personale o danni irreversibili all\'impianto.'}
        </p>

        {blockedReference && (
          <div className="p-3 rounded-xl bg-white border border-red-200 text-xs text-red-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              Classificazione rilevata:{' '}
              <strong className="font-mono">{blockedReference.sintomo_o_codice_errore}</strong> —{' '}
              {blockedReference.titolo_breve} (<code>alto_assistenza</code>)
            </span>
          </div>
        )}

        {safety?.categories?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {safety.categories.map((cat) => (
              <span
                key={cat}
                className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-300"
              >
                {cat}
              </span>
            ))}
          </div>
        )}

        <div className="bg-white rounded-xl border border-red-200 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-red-800 mb-2">
            Comportamento sicuro immediato (nessuna manovra tecnica fai-da-te):
          </p>
          <ul className="space-y-1.5 text-sm text-slate-800 list-disc pl-5">
            {(safety?.passiveSafetySteps || []).map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={onGenerateReport}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm sm:text-base shadow-md transition-colors"
        >
          <FileWarning className="w-5 h-5" />
          Genera riepilogo per assistenza
        </button>
      </div>
    </div>
  );
}
