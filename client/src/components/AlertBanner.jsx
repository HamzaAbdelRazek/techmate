import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Check, Activity } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function AlertBanner() {
  const navigate = useNavigate();
  const { activeAlerts, acknowledgeAlert } = useApp();

  if (!activeAlerts || activeAlerts.length === 0) return null;

  return (
    <div className="no-print bg-red-600 text-white border-b-2 border-red-800 shadow-md">
      <div className="max-w-6xl mx-auto px-4 py-2.5 space-y-2">
        {activeAlerts.slice(0, 3).map((alert) => {
          const isPreAlert = alert.livello === 'pre_allarme';
          return (
            <div
              key={alert.id}
              className={`rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                isPreAlert
                  ? 'bg-amber-500/95 text-slate-950 border border-amber-300'
                  : 'bg-red-700/90 text-white border border-red-400/50'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                    isPreAlert ? 'bg-amber-950/15' : 'bg-white/15 animate-pulse'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="text-sm leading-snug">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/20">
                      {isPreAlert ? 'PRE-ALLARME PLC' : 'ALLARME SENSORE / PLC'}
                    </span>
                    <span className="font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-white text-red-700">
                      {alert.codice_errore}
                    </span>
                    {alert.valore_sensore && (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold px-1.5 py-0.5 rounded bg-black/20">
                        <Activity className="w-3 h-3" />
                        {alert.valore_sensore}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold mt-1">
                    {alert.device_nome} — {alert.messaggio}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/diagnosi/${alert.device_id}?code=${encodeURIComponent(
                        alert.codice_errore
                      )}&alertId=${alert.id}`
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold shadow-sm transition-colors ${
                    isPreAlert
                      ? 'bg-slate-900 text-white hover:bg-slate-800'
                      : 'bg-white text-red-700 hover:bg-red-50'
                  }`}
                >
                  Apri diagnosi guidata
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => acknowledgeAlert(alert.id)}
                  className="p-2 rounded-lg bg-black/20 hover:bg-black/30 transition-colors"
                  title="Archivia allarme"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
