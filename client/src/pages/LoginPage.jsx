import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogIn,
  UserPlus,
  ShieldCheck,
  House,
  HardHat,
  GraduationCap,
  AlertCircle,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useApp, DEMO_ACCOUNTS } from '../context/AppContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, registerDomestic, loginAsDemoRole } = useApp();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function redirectAfterLogin(user) {
    if (user.ruolo === 'admin') return navigate('/admin');
    if (user.ruolo === 'esperto') return navigate('/esperto');
    return navigate('/dispositivi');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let user;
      if (mode === 'register') {
        user = await registerDomestic({ nome, email, password });
      } else {
        user = await login(email, password);
      }
      redirectAfterLogin(user);
    } catch (err) {
      setError(err.message || 'Errore di autenticazione.');
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickDemo(roleKey) {
    setError('');
    setLoading(true);
    try {
      const user = await loginAsDemoRole(roleKey);
      redirectAfterLogin(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // I profili demo rapidi sono solo per utenti Casa e Azienda; l'Admin effettua sempre il login con credenziali nel form
  const quickProfiles = [
    {
      key: 'domestico',
      icon: House,
      badge: 'CASA',
      style: 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/60 text-emerald-950',
      iconStyle: 'bg-emerald-600 text-white',
    },
    {
      key: 'operatore',
      icon: HardHat,
      badge: 'AZIENDA',
      style: 'border-blue-200 hover:border-blue-400 bg-blue-50/60 text-blue-950',
      iconStyle: 'bg-blue-600 text-white',
    },
    {
      key: 'esperto',
      icon: GraduationCap,
      badge: 'ESPERTO',
      style: 'border-indigo-200 hover:border-indigo-400 bg-indigo-50/60 text-indigo-950',
      iconStyle: 'bg-indigo-600 text-white',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
      {/* Colonna Sinistra: Form Login / Registrazione Utente Domestico */}
      <div className="lg:col-span-3 bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-900 text-white">
            <Lock className="w-3.5 h-3.5" />
            Accesso Autenticato TechMate
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-3">
            {mode === 'login' ? 'Accedi al tuo account' : 'Crea account Utente Domestico'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {mode === 'login'
              ? 'Usa le tue credenziali Admin, Casa o Azienda per accedere con i permessi corretti.'
              : 'Registrati per scegliere i tuoi elettrodomestici dal catalogo ufficiale TechMate Casa.'}
          </p>
        </div>

        {/* Switch Accedi / Registrati */}
        <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-bold transition-all ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <LogIn className="w-4 h-4" />
            Accedi
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-bold transition-all ${
              mode === 'register' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            Registrati (Casa)
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome e Cognome *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="es. Giulia Rossi"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@techmate.it oppure marco.bianchi@casa.local"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition-colors disabled:opacity-60"
          >
            {loading
              ? 'Accesso in corso...'
              : mode === 'login'
              ? 'Accedi con credenziali'
              : 'Crea account e scegli i tuoi dispositivi'}
          </button>
        </form>
      </div>

      {/* Colonna Destra: Accesso rapido Demo Utenti + nota Admin */}
      <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
        <div>
          <h2 className="font-extrabold text-base text-slate-900">
            Accesso rapido Demo (Casa &amp; Azienda)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Seleziona un profilo utente demo oppure accedi come <strong>Admin</strong> dal form a sinistra.
          </p>
        </div>

        <div className="p-3 rounded-2xl bg-violet-50 border border-violet-200 text-xs text-violet-900 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
          <span>
            <strong>Accesso Amministratore protetto:</strong> inserisci email e password Admin nel
            form per accedere al Pannello Admin e alla Documentazione Tecnica riservata.
          </span>
        </div>

        <div className="space-y-2.5">
          {quickProfiles.map((p) => {
            const Icon = p.icon;
            const acc = DEMO_ACCOUNTS[p.key];
            return (
              <button
                key={p.key}
                type="button"
                disabled={loading}
                onClick={() => handleQuickDemo(p.key)}
                className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all disabled:opacity-60 ${p.style}`}
              >
                <div className="flex items-start gap-3">
                  <div className={`p-2 rounded-xl shrink-0 ${p.iconStyle}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-xs sm:text-sm leading-snug">
                        {acc.label}
                      </span>
                      <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-white/80 shrink-0">
                        {p.badge}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-80 mt-0.5 leading-snug">
                      {acc.description}
                    </p>
                    <p className="text-[10px] font-mono opacity-75 mt-1">
                      {acc.email} / {acc.password}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
