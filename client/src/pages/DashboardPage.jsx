import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Wrench,
  Clock,
  Activity,
  RefreshCw,
  BarChart3,
  History,
  Trash2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { apiDelete, apiGet } from '../api/client';
import { useApp } from '../context/AppContext';

function formatDuration(seconds) {
  const s = Number(seconds) || 0;
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

export default function DashboardPage() {
  const { ambito, organizationId, organizationName, isAuthenticated, isAdmin, loginAsDemoRole } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);

  const isAzienda = ambito === 'aziendale';

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    setAuthRequired(false);
    try {
      const qs = new URLSearchParams({ ambito });
      if (isAzienda && organizationId) qs.set('organization_id', organizationId);
      const res = await apiGet(`/api/dashboard?${qs.toString()}`);
      setData(res);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setAuthRequired(true);
        setData(null);
      }
      setError(err.message || 'Errore nel caricamento KPI.');
    } finally {
      setLoading(false);
    }
  }, [ambito, isAzienda, organizationId, isAuthenticated]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleDeleteLog(logId) {
    if (!window.confirm('Eliminare questo record dallo storico diagnostico?')) return;
    try {
      await apiDelete(`/api/dashboard/logs/${logId}`);
      loadDashboard();
    } catch (err) {
      setError(err.message);
    }
  }

  const chartData = (data?.top_devices || []).map((d) => ({
    name: d.nome.length > 22 ? `${d.nome.slice(0, 22)}…` : d.nome,
    fullName: d.nome,
    Risolti: Number(d.risolti) || 0,
    Assistenza: Number(d.assistenza) || 0,
    'Non risolti': Number(d.non_risolti) || 0,
  }));

  return (
    <div className="space-y-6">
      {/* Header Dashboard */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Dashboard Impatto &amp; Storico
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            KPI calcolati in tempo reale da SQLite per{' '}
            <strong>
              {isAzienda ? `TechMate Azienda (${organizationName})` : 'TechMate Casa (Domestico)'}
            </strong>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold shadow-xs self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Aggiorna KPI
        </button>
      </div>

      {error && (
        <div className="p-5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>{error}</span>
          {authRequired && isAzienda && (
            <button
              type="button"
              onClick={() => loginAsDemoRole('operatore')}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
            >
              Accedi come Operatore Aziendale Demo
            </button>
          )}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* 4 Card KPI Principali */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Risolti senza assistenza
                </span>
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {data.kpi.risolti_senza_assistenza}
              </p>
              <p className="text-xs text-emerald-700 font-semibold mt-1">
                {data.kpi.tasso_risoluzione_autonoma}% tasso risoluzione autonoma
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Inviati in assistenza
                </span>
                <div className="p-2 rounded-xl bg-red-50 text-red-600">
                  <Wrench className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {data.kpi.inviati_assistenza}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Inclusi blocchi sicurezza alto rischio
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Durata media diagnosi
                </span>
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Clock className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {formatDuration(data.kpi.durata_media_secondi)}
              </p>
              <p className="text-xs text-slate-500 mt-1">Tempo medio guidato</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Interventi registrati
                </span>
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Activity className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {data.kpi.totale_interventi}
              </p>
              <p className="text-xs text-slate-500 mt-1">Storico diagnostico SQLite</p>
            </div>
          </section>

          {/* Tasso successo per fonte + Grafico dispositivi */}
          <section className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            {/* Tasso successo per fonte */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <h2 className="font-extrabold text-base text-slate-900">
                Tasso di successo per fonte (Trust Score)
              </h2>
              <div className="space-y-4">
                {(data.success_by_source || []).map((item) => {
                  const pct = item.tasso_successo;
                  const barColor =
                    item.origine === 'ufficiale_datasheet'
                      ? 'bg-emerald-500'
                      : item.origine === 'esperto'
                      ? 'bg-blue-600'
                      : 'bg-amber-500';

                  return (
                    <div key={item.origine} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">{item.label}</span>
                        <span className="font-mono font-bold text-slate-700">
                          {pct !== null ? `${pct}%` : 'N/D'}
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${pct !== null ? pct : 0}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {item.success_count} successi • {item.fail_count} non risolti (
                        {item.solutions_count} procedure attive)
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grafico dispositivi con più segnalazioni */}
            <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-600" />
                <h2 className="font-extrabold text-base text-slate-900">
                  Dispositivi con più segnalazioni
                </h2>
              </div>

              {chartData.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">
                  Nessun dato disponibile per il grafico.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip
                        labelFormatter={(label, payload) =>
                          payload?.[0]?.payload?.fullName || label
                        }
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Risolti" fill="#10b981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Assistenza" fill="#ef4444" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Non risolti" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {/* Storico ultimi interventi */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
              <History className="w-5 h-5 text-slate-600" />
              <h2 className="font-extrabold text-base text-slate-900">
                Storico ultimi interventi ({data.recent_logs?.length || 0})
              </h2>
            </div>

            {!data.recent_logs || data.recent_logs.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Nessun intervento ancora registrato in questo ambito.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <th className="py-3 px-4">Data / Ora</th>
                      <th className="py-3 px-4">Dispositivo</th>
                      <th className="py-3 px-4">Sintomo / Procedura</th>
                      <th className="py-3 px-4">Esito</th>
                      <th className="py-3 px-4">Durata</th>
                      {isAdmin && <th className="py-3 px-4 text-right">Admin</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recent_logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-xs font-mono text-slate-500 whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 text-xs sm:text-sm">
                            {log.device_nome}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {log.user_nome || 'Utente'}
                          </p>
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <p className="font-semibold text-slate-800 text-xs sm:text-sm">
                            {log.sintomo_segnalato}
                          </p>
                          {log.solution_titolo && (
                            <p className="text-xs text-blue-700 mt-0.5">
                              Procedura: {log.solution_titolo}
                            </p>
                          )}
                          {log.note_utente && (
                            <p className="text-xs text-slate-500 italic mt-0.5">
                              &quot;{log.note_utente}&quot;
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {log.esito === 'risolto' ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                              ✅ Risolto
                            </span>
                          ) : log.esito === 'inviato_assistenza' ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700">
                              🛠️ Assistenza
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                              ❌ Non risolto
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-600 whitespace-nowrap">
                          {formatDuration(log.durata_secondi)}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(log.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                              title="Elimina record (Admin)"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
