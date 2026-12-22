import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogIn,
  AlertCircle,
  Lock,
  User,
  ShieldCheck,
  House,
  HardHat,
  GraduationCap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const ROLES = [
  { value: 'domestico', label: 'Utente Domestico', icon: House },
  { value: 'operatore', label: 'Operatore Aziendale', icon: HardHat },
  { value: 'esperto', label: 'Esperto Aziendale', icon: GraduationCap },
  { value: 'admin', label: 'Admin', icon: ShieldCheck },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useApp();

  const [ruolo, setRuolo] = useState('domestico');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(identifier.trim(), password, ruolo);
      if (user.ruolo === 'admin') return navigate('/admin');
      if (user.ruolo === 'esperto') return navigate('/esperto');
      return navigate('/dispositivi');
    } catch (err) {
      setError(err.message || 'Credenziali non valide.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-4 sm:py-8">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto shadow-sm">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 pt-1">Login TechMate</h1>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Scelta del Ruolo */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ruolo
            </label>
            <div className="grid grid-cols-2 gap-2">
              {ROLES.map((item) => {
                const Icon = item.icon;
                const active = ruolo === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => {
                      setRuolo(item.value);
                      setError('');
                    }}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all text-left ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Campo User / Email */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              User / Email
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Inserisci user o email"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Campo Password */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Inserisci password"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Unico tasto Login */}
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition-colors disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Accesso in corso...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
}
