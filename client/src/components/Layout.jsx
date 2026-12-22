import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Cpu,
  BarChart3,
  GraduationCap,
  Wrench,
  Building2,
  House,
  Zap,
  ChevronDown,
  Radio,
  ShieldCheck,
  LogIn,
  LogOut,
  Mail,
} from 'lucide-react';
import { useApp, PLC_ALERT_PRESETS } from '../context/AppContext';
import AlertBanner from './AlertBanner';

export default function Layout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    ambito,
    ruolo,
    isAuthenticated,
    isAdmin,
    isEsperto,
    organizationName,
    currentUser,
    activeAlerts,
    sseConnected,
    simulatingAlert,
    unreadMessagesCount,
    selectCasaMode,
    selectAziendaMode,
    toggleAziendaRole,
    triggerSimulatedAlert,
    logout,
  } = useApp();

  const [simMenuOpen, setSimMenuOpen] = useState(false);
  const [simFeedback, setSimFeedback] = useState('');

  const isAzienda = ambito === 'aziendale';

  const navItems = [
    { to: '/', label: 'Home', icon: Home, exact: true },
    { to: '/dispositivi', label: isAzienda ? 'Macchinari' : 'Dispositivi', icon: Cpu },
    ...(isAdmin || (isAzienda && isEsperto)
      ? [{ to: '/esperto', label: 'Esperto', icon: GraduationCap }]
      : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
    ...(isAuthenticated
      ? [{ to: '/messaggi', label: 'Mail', icon: Mail, badge: unreadMessagesCount }]
      : []),
    { to: '/dashboard', label: 'Dashboard', icon: BarChart3 },
  ];

  const isActive = (item) => {
    if (item.exact) return location.pathname === item.to;
    return location.pathname.startsWith(item.to);
  };

  async function handleSimulate(preset) {
    setSimMenuOpen(false);
    setSimFeedback('');
    try {
      await triggerSimulatedAlert(preset);
      setSimFeedback(`Allarme ${preset.payload.codice_errore} inviato via POST /api/alert`);
      setTimeout(() => setSimFeedback(''), 4000);
    } catch (err) {
      setSimFeedback(`Errore invio allarme: ${err.message}`);
    }
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Header fisso mobile-first */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-sm transition-colors ${
                isAdmin
                  ? 'bg-gradient-to-br from-violet-600 to-indigo-700 text-white'
                  : isAzienda
                  ? 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white'
                  : 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
              }`}
            >
              {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
            </div>
            <div className="leading-tight">
              <div className="font-extrabold text-base tracking-tight text-slate-900 flex items-center gap-1.5">
                TechMate
                <span
                  className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    isAdmin
                      ? 'bg-violet-50 text-violet-700 border border-violet-200'
                      : isAzienda
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  {isAdmin ? 'Admin' : isAzienda ? 'Azienda' : 'Casa'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                {isAdmin
                  ? 'Gestione Catalogo & Datasheet'
                  : isAzienda
                  ? organizationName
                  : 'Catalogo & Memoria Domestica'}
              </p>
            </div>
          </Link>

          {/* Navigazione Desktop */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? isAdmin && item.to === '/admin'
                        ? 'bg-violet-50 text-violet-700 font-semibold'
                        : isAzienda
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'bg-emerald-50 text-emerald-700 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                  {item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-red-600 text-white leading-none">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Controlli rapidi modalità / ruolo / simulatore PLC / Login */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Switch rapido Casa / Azienda */}
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={async () => {
                  await selectCasaMode();
                  if (location.pathname === '/esperto') navigate('/dispositivi');
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold transition-all ${
                  !isAzienda
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Passa a TechMate Casa (Domestico)"
              >
                <House className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Casa</span>
              </button>
              <button
                type="button"
                onClick={() => selectAziendaMode('operatore')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold transition-all ${
                  isAzienda
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Passa a TechMate Azienda (Industriale)"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Azienda</span>
              </button>
            </div>

            {/* Switch rapido Operatore / Esperto (solo Azienda non-Admin) */}
            {isAzienda && !isAdmin && (
              <button
                type="button"
                onClick={toggleAziendaRole}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  isEsperto
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                }`}
                title="Switch rapido ruolo demo (Operatore / Esperto)"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>{isEsperto ? 'Esperto' : 'Operatore'}</span>
              </button>
            )}

            {/* Pulsante Simulatore Allarme Sensore / PLC (solo Azienda) */}
            {isAzienda && (
              <div className="relative">
                <button
                  type="button"
                  disabled={simulatingAlert}
                  onClick={() => setSimMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition-colors disabled:opacity-60"
                  title="Simula un allarme reale inviando JSON a POST /api/alert"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Simula PLC</span>
                  <ChevronDown className="w-3 h-3" />
                </button>

                {simMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setSimMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50">
                      <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1">
                        <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Radio className="w-3.5 h-3.5 text-amber-500" />
                          Simulatore Sensore / PLC (POST /api/alert)
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Invia un vero payload JSON all&apos;API IoT e aggiorna la UI in tempo reale.
                        </p>
                      </div>
                      <div className="space-y-1">
                        {PLC_ALERT_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSimulate(preset)}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-red-700">
                                {preset.payload.codice_errore}
                              </span>
                              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                {preset.payload.valore_sensore}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 mt-0.5 leading-snug">
                              {preset.payload.messaggio}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Pulsante Login / Logout */}
            {isAuthenticated ? (
              <div className="flex items-center gap-1">
                <Link
                  to="/login"
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                  title="Cambia account"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Cambia</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-700 transition-colors"
                  title="Esci dall'account"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Esci</span>
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Accedi</span>
              </Link>
            )}
          </div>
        </div>

        {/* Barra info utente & stato stream IoT */}
        <div className="bg-slate-50 border-t border-slate-100">
          <div className="max-w-6xl mx-auto px-4 py-1 flex items-center justify-between text-[11px] text-slate-500 gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              {isAuthenticated ? (
                <span>
                  Account:{' '}
                  <strong className="text-slate-800">{currentUser?.nome}</strong>{' '}
                  <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-bold">
                    {ruolo}
                  </span>
                </span>
              ) : (
                <span>
                  Ospite —{' '}
                  <Link to="/login" className="text-blue-600 font-semibold hover:underline">
                    Accedi (Admin / Casa / Azienda)
                  </Link>
                </span>
              )}
              {isAzienda && (
                <span className="hidden sm:inline text-slate-400">
                  • Isolamento <code className="font-mono text-slate-600">org_fvg_demo</code>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {simFeedback && (
                <span className="text-amber-700 font-semibold">{simFeedback}</span>
              )}
              {isAzienda && (
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    {sseConnected ? 'Telemetria PLC Live (SSE)' : 'Monitoraggio PLC (Polling)'}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Banner Allarmi IoT Real-Time */}
      {isAzienda && activeAlerts.length > 0 && <AlertBanner />}

      {/* Contenuto principale */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5 pb-24 md:pb-8">
        {children}
      </main>

      {/* Bottom Navigation Bar Mobile-First */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-lg">
        <div
          className="grid h-16 max-w-lg mx-auto"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? isAdmin && item.to === '/admin'
                      ? 'text-violet-700'
                      : isAzienda
                      ? 'text-blue-700'
                      : 'text-emerald-700'
                    : 'text-slate-500'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 px-1 rounded-full text-[9px] font-extrabold bg-red-600 text-white leading-tight">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
