import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  House,
  Building2,
  ArrowRight,
  ShieldCheck,
  QrCode,
  Radio,
  Sparkles,
  GraduationCap,
  HardHat,
  CheckCircle2,
  Lock,
  Users,
  LogIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function HomePage() {
  const navigate = useNavigate();
  const {
    organizationName,
    isAdmin,
    selectCasaMode,
    selectAziendaMode,
  } = useApp();

  const [selectedAziendaRole, setSelectedAziendaRole] = useState('operatore');
  const [busy, setBusy] = useState(false);

  async function enterCasa() {
    setBusy(true);
    try {
      await selectCasaMode();
      navigate('/dispositivi');
    } finally {
      setBusy(false);
    }
  }

  async function enterAzienda() {
    setBusy(true);
    try {
      await selectAziendaMode(selectedAziendaRole);
      navigate(selectedAziendaRole === 'esperto' ? '/esperto' : '/dispositivi');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Hero Banner Tech-Industriale Luminoso */}
      <section className="relative overflow-hidden rounded-3xl bg-white border border-slate-200 shadow-sm p-6 sm:p-10">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-blue-50 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 w-72 h-72 rounded-full bg-emerald-50 blur-3xl pointer-events-none" />

        <div className="relative max-w-3xl space-y-4">
          <div className="inline-flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-900 text-white">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Fabbricando 2027 • ITS Academy Smart Automation Udine
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              Catalogo Certificato Admin + Motore Locale Deterministico
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
            TechMate: diagnosi guidata e memoria condivisa,{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-blue-700">
              dalla casa all&apos;industria
            </span>
            .
          </h1>

          <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
            Un unico motore di diagnosi intelligente con <strong>ruoli chiari e ambienti isolati</strong>:
            l&apos;<strong>Admin</strong> gestisce il catalogo dispositivi e i datasheet ufficiali, gli
            utenti domestici scelgono i propri elettrodomestici dalla lista certificata, e le aziende
            operano su macchinari privati con allarmi live da sensori e PLC.
          </p>
        </div>
      </section>

      {/* Due Card Grandi: TechMate Casa vs TechMate Azienda */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: TechMate Casa */}
        <div className="bg-white rounded-3xl border-2 border-emerald-200 hover:border-emerald-400 shadow-sm hover:shadow-md transition-all p-6 sm:p-7 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md">
                <House className="w-7 h-7" />
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                Modalità Domestica
              </span>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">TechMate Casa</h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Scegli i tuoi elettrodomestici dal <strong>Catalogo Ufficiale TechMate</strong> (con
                datasheet già caricati e verificati dall&apos;Admin) e risolvi i guasti con la{' '}
                <strong>memoria condivisa anonima</strong>.
              </p>
            </div>

            <ul className="space-y-2 text-sm text-slate-700 pt-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Lista catalogo pronta: seleziona i dispositivi che hai in casa in 1 clic</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Datasheet ufficiali in sola lettura e blocco sicurezza anti-rischio</span>
              </li>
              <li className="flex items-start gap-2">
                <Users className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Condivisione anonima di soluzioni Community ordinate per % successo</span>
              </li>
            </ul>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100">
            <button
              type="button"
              disabled={busy}
              onClick={enterCasa}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base shadow-sm transition-colors disabled:opacity-60"
            >
              Entra in TechMate Casa
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Card 2: TechMate Azienda */}
        <div className="bg-white rounded-3xl border-2 border-blue-200 hover:border-blue-400 shadow-sm hover:shadow-md transition-all p-6 sm:p-7 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-md">
                <Building2 className="w-7 h-7" />
              </div>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                <Lock className="w-3 h-3" />
                Dati Privati Aziendali
              </span>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">TechMate Azienda</h2>
              <p className="text-xs font-semibold text-blue-700 mt-0.5">
                Organizzazione demo: {organizationName} (<code>org_fvg_demo</code>)
              </p>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Supporto guidato isolato per macchinari industriali, scansione QR a bordo macchina,
                allarmi live da sensori/PLC e <strong>know-how senior validato</strong>.
              </p>
            </div>

            {/* Switch Demo Rapido Operatore / Esperto */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Seleziona ruolo aziendale demo:
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedAziendaRole('operatore')}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                    selectedAziendaRole === 'operatore'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <HardHat className="w-4 h-4" />
                  Operatore
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAziendaRole('esperto')}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                    selectedAziendaRole === 'esperto'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  Esperto
                </button>
              </div>
              <p className="text-xs text-slate-600">
                {selectedAziendaRole === 'operatore'
                  ? '👷 Operatore (Luca Ferri): diagnosi guidata, QR macchinari e allarmi PLC.'
                  : '🎓 Esperto (Ing. Elena De Luca): dritte senior, validazione procedure e datasheet aziendali.'}
              </p>
            </div>

            <ul className="space-y-1.5 text-sm text-slate-700">
              <li className="flex items-start gap-2">
                <Radio className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>Integrazione IoT/PLC reale (<code>POST /api/alert</code>) con banner live</span>
              </li>
              <li className="flex items-start gap-2">
                <QrCode className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>QR Code stampabili per aprire subito la diagnosi a bordo impianto</span>
              </li>
            </ul>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100">
            <button
              type="button"
              disabled={busy}
              onClick={enterAzienda}
              className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl text-white font-bold text-base shadow-sm transition-colors disabled:opacity-60 ${
                selectedAziendaRole === 'esperto'
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {selectedAziendaRole === 'esperto'
                ? 'Entra nel Pannello Esperto'
                : 'Entra in Azienda come Operatore'}
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </section>

      {/* Banner Accesso Admin Catalogo */}
      <section className="rounded-3xl bg-gradient-to-r from-violet-50 to-indigo-50 border-2 border-violet-200 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700">
              Amministrazione Catalogo Dispositivi
            </span>
            <h3 className="text-lg font-extrabold text-slate-900">
              Area Admin — Aggiungi Dispositivi e Datasheet Ufficiali
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Solo l&apos;Amministratore può inserire nuovi modelli nel catalogo (Domestico e Aziendale),
              caricare i PDF dei datasheet e pubblicare le procedure ufficiali.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin ? (
            <>
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold shadow-sm"
              >
                Apri Pannello Admin
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/admin/guida"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-violet-300 text-violet-800 hover:bg-violet-100 text-sm font-bold"
              >
                Guida Tecnica &amp; API
              </Link>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              Login Amministratore
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
