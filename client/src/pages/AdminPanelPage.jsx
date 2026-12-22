import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  PlusCircle,
  Package,
  FileUp,
  BookOpenCheck,
  QrCode,
  FileText,
  Trash2,
  Upload,
  Plus,
  CheckCircle2,
  AlertCircle,
  Lock,
  Users,
  UserPlus,
  Pencil,
  RefreshCw,
  MessageSquareWarning,
  X,
  BookOpen,
  Mail,
} from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost, apiPostForm } from '../api/client';
import { useApp } from '../context/AppContext';
import QRModal from '../components/QRModal';
import DatasheetViewerModal from '../components/DatasheetViewerModal';

const ROLE_BADGES = {
  admin: 'bg-violet-100 text-violet-800 border border-violet-300',
  esperto: 'bg-indigo-100 text-indigo-800 border border-indigo-200',
  operatore: 'bg-blue-100 text-blue-800 border border-blue-200',
  domestico: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
};

export default function AdminPanelPage() {
  const { isAdmin, currentUser } = useApp();

  const [activeTab, setActiveTab] = useState('utenti');
  const [devices, setDevices] = useState([]);
  const [users, setUsers] = useState([]);
  const [communitySolutions, setCommunitySolutions] = useState([]);
  const [filterAmbito, setFilterAmbito] = useState('tutti');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const [qrDevice, setQrDevice] = useState(null);
  const [datasheetModal, setDatasheetModal] = useState(null);

  // Gestione Utenti (Crea + Modifica)
  const [uNome, setUNome] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRuolo, setURuolo] = useState('domestico');
  const [uOrg, setUOrg] = useState('org_fvg_demo');
  const [savingUser, setSavingUser] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [savingEditUser, setSavingEditUser] = useState(false);

  // Rigenerazione QR per URL LAN / produzione
  const [qrBaseUrl, setQrBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'
  );
  const [regeneratingQrs, setRegeneratingQrs] = useState(false);

  // Modifica dispositivo inline modal
  const [editingDevice, setEditingDevice] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Form Nuovo Dispositivo (Admin-only)
  const [nome, setNome] = useState('');
  const [marca, setMarca] = useState('');
  const [modello, setModello] = useState('');
  const [categoria, setCategoria] = useState('Elettrodomestici Cucina');
  const [ambitoTarget, setAmbitoTarget] = useState('domestico');
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [pdfFile, setPdfFile] = useState(null);
  const [savingDevice, setSavingDevice] = useState(false);

  // Form Carica Datasheet su dispositivo esistente
  const [dsDeviceId, setDsDeviceId] = useState('');
  const [dsTitle, setDsTitle] = useState('');
  const [dsText, setDsText] = useState('');
  const [dsPdf, setDsPdf] = useState(null);
  const [savingDs, setSavingDs] = useState(false);

  // Form Nuova Procedura Ufficiale per dispositivo catalogo
  const [solDeviceId, setSolDeviceId] = useState('');
  const [solSymptom, setSolSymptom] = useState('');
  const [solTitle, setSolTitle] = useState('');
  const [solRisk, setSolRisk] = useState('basso');
  const [solSteps, setSolSteps] = useState(['', '']);
  const [savingSol, setSavingSol] = useState(false);

  const loadAllData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [devRes, commRes, usersRes] = await Promise.all([
        apiGet('/api/devices?ambito=all'),
        apiGet('/api/solutions?scope=all&origine=community'),
        apiGet('/api/users'),
      ]);
      const list = devRes.devices || [];
      setDevices(list);
      setCommunitySolutions(commRes.solutions || []);
      setUsers(usersRes.users || []);
      if (list.length > 0) {
        setDsDeviceId((prev) => prev || String(list[0].id));
        setSolDeviceId((prev) => prev || String(list[0].id));
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-violet-50 text-violet-700 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Area riservata all&apos;Amministratore TechMate
        </h1>
        <p className="text-sm text-slate-600">
          Solo l&apos;account <strong>Admin</strong> ha pieni poteri sulla piattaforma: creazione e
          gestione utenti, catalogo dispositivi, datasheet, procedure ufficiali, moderazione e guida
          tecnica riservata.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm shadow-sm"
          >
            <ShieldCheck className="w-4 h-4" />
            Accedi con credenziali Admin
          </Link>
        </div>
      </div>
    );
  }

  // --- GESTIONE UTENTI (CREATE / UPDATE / DELETE) ---
  async function handleCreateUser(e) {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    if (!uNome.trim() || !uEmail.trim() || uPassword.length < 4) {
      setBanner({
        type: 'error',
        text: 'Inserisci nome, email valida e password di almeno 4 caratteri.',
      });
      return;
    }

    setSavingUser(true);
    try {
      const res = await apiPost('/api/users', {
        nome: uNome.trim(),
        email: uEmail.trim(),
        password: uPassword,
        ruolo: uRuolo,
        organization_id: uRuolo === 'operatore' || uRuolo === 'esperto' ? uOrg.trim() : null,
      });
      setUNome('');
      setUEmail('');
      setUPassword('');
      setURuolo('domestico');
      setBanner({ type: 'success', text: `✅ ${res.message}` });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSavingUser(false);
    }
  }

  async function handleSaveEditUser(e) {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEditUser(true);
    setBanner({ type: '', text: '' });
    try {
      const payload = {
        nome: editingUser.nome,
        email: editingUser.email,
        ruolo: editingUser.ruolo,
        organization_id:
          editingUser.ruolo === 'operatore' || editingUser.ruolo === 'esperto'
            ? editingUser.organization_id || 'org_fvg_demo'
            : null,
      };
      if (editingUser.newPassword?.trim()) {
        payload.password = editingUser.newPassword.trim();
      }
      const res = await apiPatch(`/api/users/${editingUser.id}`, payload);
      setEditingUser(null);
      setBanner({
        type: 'success',
        text: `✅ Utente "${res.user.nome}" aggiornato (ruolo: ${res.user.ruolo}).`,
      });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSavingEditUser(false);
    }
  }

  async function handleDeleteUser(u) {
    if (
      !window.confirm(
        `Vuoi cancellare definitivamente l'utente "${u.nome}" (${u.email})? Verranno rimosse anche le sue associazioni dispositivi e mail.`
      )
    ) {
      return;
    }
    setBanner({ type: '', text: '' });
    try {
      await apiDelete(`/api/users/${u.id}`);
      setBanner({ type: 'success', text: `Utente "${u.nome}" eliminato.` });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  // --- GESTIONE DISPOSITIVI / QR / DATASHEET / PROCEDURE ---
  async function handleRegenerateQrs(e) {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    setRegeneratingQrs(true);
    try {
      const res = await apiPost('/api/devices/regenerate-qrs', {
        base_url: qrBaseUrl.trim(),
      });
      setBanner({ type: 'success', text: `✅ ${res.message}` });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setRegeneratingQrs(false);
    }
  }

  async function handleSaveEditDevice(e) {
    e.preventDefault();
    if (!editingDevice) return;
    setSavingEdit(true);
    setBanner({ type: '', text: '' });
    try {
      const res = await apiPatch(`/api/devices/${editingDevice.id}`, {
        nome: editingDevice.nome,
        marca: editingDevice.marca,
        modello: editingDevice.modello,
        categoria: editingDevice.categoria,
      });
      setEditingDevice(null);
      setBanner({
        type: 'success',
        text: `✅ Dispositivo "${res.device.nome}" aggiornato nel catalogo.`,
      });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCreateDevice(e) {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    if (!nome.trim() || !marca.trim() || !modello.trim() || !categoria.trim()) {
      setBanner({ type: 'error', text: 'Compila nome, marca, modello e categoria.' });
      return;
    }

    setSavingDevice(true);
    try {
      const formData = new FormData();
      formData.append('nome', nome.trim());
      formData.append('marca', marca.trim());
      formData.append('modello', modello.trim());
      formData.append('categoria', categoria.trim());
      formData.append('ambito', ambitoTarget);
      if (ambitoTarget === 'aziendale') {
        formData.append('organization_id', 'org_fvg_demo');
      }
      if (docTitle.trim()) formData.append('titolo_documento', docTitle.trim());
      if (docText.trim()) formData.append('testo_estratto', docText.trim());
      if (pdfFile) formData.append('datasheet_pdf', pdfFile);

      const res = await apiPostForm('/api/devices', formData);
      setNome('');
      setMarca('');
      setModello('');
      setDocTitle('');
      setDocText('');
      setPdfFile(null);
      setBanner({
        type: 'success',
        text: `✅ Dispositivo "${res.device.nome}" aggiunto al catalogo con QR Code generato.`,
      });
      await loadAllData();
      setActiveTab('catalogo');
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSavingDevice(false);
    }
  }

  async function handleUploadDatasheet(e) {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    if (!dsDeviceId || (!dsPdf && !dsText.trim())) {
      setBanner({
        type: 'error',
        text: 'Seleziona un dispositivo e allega un PDF oppure inserisci il testo estratto.',
      });
      return;
    }
    setSavingDs(true);
    try {
      const formData = new FormData();
      if (dsTitle.trim()) formData.append('titolo_documento', dsTitle.trim());
      if (dsText.trim()) formData.append('testo_estratto', dsText.trim());
      if (dsPdf) formData.append('datasheet_pdf', dsPdf);
      const res = await apiPostForm(`/api/devices/${dsDeviceId}/datasheets`, formData);
      setDsTitle('');
      setDsText('');
      setDsPdf(null);
      setBanner({
        type: 'success',
        text: res.warning
          ? `✅ Datasheet caricato (${res.warning})`
          : '✅ Datasheet ufficiale salvato e indicizzato per la diagnosi.',
      });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSavingDs(false);
    }
  }

  async function handleCreateOfficialSolution(e) {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    const cleanSteps = solSteps.map((s) => s.trim()).filter(Boolean);
    if (!solDeviceId || !solSymptom.trim() || !solTitle.trim() || cleanSteps.length === 0) {
      setBanner({
        type: 'error',
        text: 'Compila dispositivo, sintomo/codice, titolo e almeno un passo.',
      });
      return;
    }
    setSavingSol(true);
    try {
      await apiPost('/api/solutions', {
        device_id: Number(solDeviceId),
        sintomo_o_codice_errore: solSymptom.trim(),
        titolo_breve: solTitle.trim(),
        passi: cleanSteps,
        livello_rischio: solRisk,
        origine: 'ufficiale_datasheet',
        autore_nome: 'Datasheet Ufficiale (Admin)',
      });
      setSolSymptom('');
      setSolTitle('');
      setSolSteps(['', '']);
      setSolRisk('basso');
      setBanner({
        type: 'success',
        text: '✅ Procedura ufficiale da datasheet pubblicata sul dispositivo selezionato!',
      });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSavingSol(false);
    }
  }

  async function handleDeleteDevice(device) {
    if (
      !window.confirm(
        `Vuoi eliminare definitivamente "${device.nome}" dal catalogo TechMate (inclusi QR e PDF)?`
      )
    ) {
      return;
    }
    try {
      await apiDelete(`/api/devices/${device.id}`);
      setBanner({ type: 'success', text: `Dispositivo "${device.nome}" rimosso dal catalogo.` });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteSolution(sol) {
    if (!window.confirm(`Rimuovere la soluzione Community "${sol.titolo_breve}"?`)) return;
    try {
      await apiDelete(`/api/solutions/${sol.id}`);
      setBanner({
        type: 'success',
        text: `Soluzione Community "${sol.titolo_breve}" rimossa dalla moderazione.`,
      });
      loadAllData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function openDatasheets(device) {
    try {
      const detail = await apiGet(`/api/devices/${device.id}`);
      setDatasheetModal({ device, datasheets: detail.datasheets || [] });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  const visibleDevices = devices.filter(
    (d) => filterAmbito === 'tutti' || d.ambito === filterAmbito
  );

  const domesticCount = devices.filter((d) => d.ambito === 'domestico').length;
  const corpCount = devices.filter((d) => d.ambito === 'aziendale').length;

  return (
    <div className="space-y-5">
      {/* Header Super-Admin */}
      <div className="bg-gradient-to-r from-violet-700 to-indigo-700 text-white rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              Super-Admin TechMate • Autorizzazioni Complete
            </span>
            <h1 className="text-2xl font-extrabold mt-2">
              Pannello Admin — Utenti, Catalogo &amp; Controllo Totale
            </h1>
            <p className="text-sm text-violet-100 mt-0.5">
              Crea/modifica/elimina utenti di ogni ruolo, gestisci dispositivi, datasheet, procedure,
              mail broadcast, log diagnostici e documentazione tecnica.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/guida"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-violet-800 hover:bg-violet-50 font-bold text-xs sm:text-sm shadow-sm"
            >
              <BookOpen className="w-4 h-4" />
              Guida Tecnica &amp; API
            </Link>
            <div className="bg-white/10 rounded-xl px-3.5 py-2 text-center border border-white/15">
              <p className="text-[10px] uppercase tracking-wider text-violet-100">Utenti</p>
              <p className="text-xl font-extrabold">{users.length}</p>
            </div>
            <div className="bg-white/10 rounded-xl px-3.5 py-2 text-center border border-white/15">
              <p className="text-[10px] uppercase tracking-wider text-violet-100">Casa</p>
              <p className="text-xl font-extrabold">{domesticCount}</p>
            </div>
            <div className="bg-white/10 rounded-xl px-3.5 py-2 text-center border border-white/15">
              <p className="text-[10px] uppercase tracking-wider text-violet-100">Azienda</p>
              <p className="text-xl font-extrabold">{corpCount}</p>
            </div>
          </div>
        </div>
      </div>

      {banner.text && (
        <div
          className={`p-4 rounded-2xl border text-sm font-medium flex items-start gap-2 ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          {banner.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Tabs Admin (6 sezioni complete) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {[
          { id: 'utenti', label: `Utenti (${users.length})`, icon: Users },
          { id: 'catalogo', label: 'Catalogo', icon: Package },
          { id: 'nuovo', label: '+ Dispositivo', icon: PlusCircle },
          { id: 'datasheet', label: 'Datasheet', icon: FileUp },
          { id: 'procedura', label: 'Procedure', icon: BookOpenCheck },
          {
            id: 'community',
            label: `Community (${communitySolutions.length})`,
            icon: MessageSquareWarning,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 py-3 px-2.5 rounded-xl text-xs font-bold border transition-all ${
                active
                  ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: GESTIONE UTENTI (CREA / MODIFICA RUOLO & PASSWORD / ELIMINA) */}
      {activeTab === 'utenti' && (
        <div className="space-y-5">
          {/* Form Crea Nuovo Utente */}
          <form
            onSubmit={handleCreateUser}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-violet-600" />
              <h2 className="font-extrabold text-base sm:text-lg text-slate-900">
                Crea nuovo utente (qualsiasi ruolo)
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome e Cognome *
                </label>
                <input
                  type="text"
                  required
                  value={uNome}
                  onChange={(e) => setUNome(e.target.value)}
                  placeholder="es. Andrea Verdi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  placeholder="es. andrea.verdi@azienda.it"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (min. 4 caratteri) *
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ruolo *</label>
                <select
                  value={uRuolo}
                  onChange={(e) => setURuolo(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="domestico">🏠 Utente Domestico (Casa)</option>
                  <option value="operatore">👷 Operatore Aziendale</option>
                  <option value="esperto">🎓 Esperto Aziendale</option>
                  <option value="admin">🛡️ Admin Piattaforma (Pieni Poteri)</option>
                </select>
              </div>

              {(uRuolo === 'operatore' || uRuolo === 'esperto') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID Organizzazione Aziendale
                  </label>
                  <input
                    type="text"
                    value={uOrg}
                    onChange={(e) => setUOrg(e.target.value)}
                    placeholder="org_fvg_demo"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              )}

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingUser}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm shadow-xs disabled:opacity-60"
                >
                  <UserPlus className="w-4 h-4" />
                  {savingUser ? 'Creazione...' : 'Crea Utente'}
                </button>
              </div>
            </div>
          </form>

          {/* Elenco Utenti Registrati */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-extrabold text-base text-slate-900">
                Utenti registrati nella piattaforma ({users.length})
              </h2>
            </div>

            {loading ? (
              <p className="p-6 text-sm text-slate-500">Caricamento utenti...</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <div
                      key={u.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{u.nome}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                              ROLE_BADGES[u.ruolo] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {u.ruolo}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                              TU
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {u.email}
                          {u.organization_id && ` • Org: ${u.organization_id}`} •{' '}
                          {u.logs_count || 0} interventi
                          {u.ruolo === 'domestico' && ` • ${u.devices_count || 0} dispositivi`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        {!isSelf && (
                          <Link
                            to={`/messaggi?to=${u.id}`}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            Mail
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingUser({ ...u, newPassword: '' })}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Modifica
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleDeleteUser(u)}
                          className="p-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={isSelf ? 'Non puoi eliminare il tuo account' : 'Elimina utente'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: Catalogo Completo + Rigenerazione QR LAN */}
      {activeTab === 'catalogo' && (
        <div className="space-y-4">
          <form
            onSubmit={handleRegenerateQrs}
            className="bg-white rounded-2xl border border-violet-200 p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between shadow-xs"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-violet-700 flex items-center gap-1.5">
                <QrCode className="w-4 h-4" />
                Rigenera QR Code per Demo Smartphone / LAN
              </p>
              <p className="text-xs text-slate-600">
                Inserisci l&apos;URL raggiungibile dagli smartphone (es.{' '}
                <code>http://192.168.1.50:5173</code>) per aggiornare subito tutti i QR stampabili.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              <input
                type="url"
                required
                value={qrBaseUrl}
                onChange={(e) => setQrBaseUrl(e.target.value)}
                placeholder="http://192.168.1.50:5173"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                type="submit"
                disabled={regeneratingQrs}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${regeneratingQrs ? 'animate-spin' : ''}`} />
                {regeneratingQrs ? 'Rigenerazione...' : 'Rigenera tutti i QR'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-base text-slate-900">
                Tutti i dispositivi nel catalogo ({visibleDevices.length})
              </h2>
              <div className="flex items-center gap-1.5">
                {[
                  { key: 'tutti', label: 'Tutti' },
                  { key: 'domestico', label: 'Catalogo Casa' },
                  { key: 'aziendale', label: 'Azienda' },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilterAmbito(f.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      filterAmbito === f.key
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="p-6 text-sm text-slate-500">Caricamento catalogo...</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleDevices.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            d.ambito === 'domestico'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {d.ambito === 'domestico' ? 'Catalogo Casa' : 'Azienda (org_fvg_demo)'}
                        </span>
                        <span className="text-xs font-mono text-slate-500">ID #{d.id}</span>
                        <span className="text-xs text-slate-500">• {d.categoria}</span>
                      </div>
                      <h3 className="font-bold text-slate-900 mt-1">{d.nome}</h3>
                      <p className="text-xs text-slate-500 font-mono">
                        {d.marca} • {d.modello} • {d.datasheets_count} datasheet •{' '}
                        {d.solutions_count} procedure
                        {d.ambito === 'domestico' && (
                          <span className="ml-2 inline-flex items-center gap-1 text-emerald-700 font-sans font-semibold">
                            <Users className="w-3 h-3" /> {d.owners_count} utenti
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setEditingDevice({ ...d })}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Modifica
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrDevice(d)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        QR
                      </button>
                      <button
                        type="button"
                        onClick={() => openDatasheets(d)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Datasheet
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDevice(d)}
                        className="p-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700"
                        title="Elimina dispositivo dal catalogo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Aggiungi Nuovo Dispositivo */}
      {activeTab === 'nuovo' && (
        <form
          onSubmit={handleCreateDevice}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div>
            <h2 className="font-extrabold text-lg text-slate-900">
              Aggiungi nuovo dispositivo al catalogo TechMate
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              I dispositivi domestici aggiunti qui compaiono subito nella lista catalogo da cui gli
              utenti Casa scelgono i propri elettrodomestici.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Destinazione / Ambito *
              </label>
              <select
                value={ambitoTarget}
                onChange={(e) => setAmbitoTarget(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="domestico">🏠 Catalogo Domestico (TechMate Casa)</option>
                <option value="aziendale">🏭 Macchinario Aziendale (Officina FVG Demo)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Categoria *</label>
              <input
                type="text"
                required
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome dispositivo / macchinario *
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="es. Asciugatrice DrySmart HeatPump 9kg"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Marca *</label>
              <input
                type="text"
                required
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Modello *</label>
              <input
                type="text"
                required
                value={modello}
                onChange={(e) => setModello(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Datasheet Ufficiale (opzionale)
            </p>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Titolo datasheet"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-violet-400 bg-slate-50 cursor-pointer text-sm text-slate-600">
              <Upload className="w-4 h-4 text-violet-600" />
              <span>
                {pdfFile
                  ? `PDF selezionato: ${pdfFile.name}`
                  : 'Allega PDF datasheet (opzionale, max 15 MB)'}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
              />
            </label>
            <textarea
              rows={4}
              value={docText}
              onChange={(e) => setDocText(e.target.value)}
              placeholder="Testo estratto / guida all'uso / codici errore..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingDevice}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm shadow-sm disabled:opacity-60"
          >
            <PlusCircle className="w-4 h-4" />
            {savingDevice ? 'Salvataggio...' : 'Salva dispositivo nel Catalogo + QR'}
          </button>
        </form>
      )}

      {/* TAB 3: Carica Datasheet */}
      {activeTab === 'datasheet' && (
        <form
          onSubmit={handleUploadDatasheet}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
        >
          <h2 className="font-extrabold text-lg text-slate-900">
            Carica nuovo Datasheet ufficiale (PDF o testo)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dispositivo *
              </label>
              <select
                value={dsDeviceId}
                onChange={(e) => setDsDeviceId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    [{d.ambito === 'domestico' ? 'Casa' : 'Azienda'}] {d.nome} ({d.modello})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Titolo documento
              </label>
              <input
                type="text"
                value={dsTitle}
                onChange={(e) => setDsTitle(e.target.value)}
                placeholder="es. Scheda Manutenzione Rev. 2"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-violet-400 bg-slate-50 cursor-pointer text-sm text-slate-600">
            <Upload className="w-4 h-4 text-violet-600" />
            <span>{dsPdf ? `PDF selezionato: ${dsPdf.name}` : 'Scegli file PDF datasheet'}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => setDsPdf(e.target.files?.[0] || null)}
            />
          </label>

          <textarea
            rows={5}
            value={dsText}
            onChange={(e) => setDsText(e.target.value)}
            placeholder="Inserisci testo estratto, guida rapida all'uso e codici errore..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />

          <button
            type="submit"
            disabled={savingDs}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm"
          >
            <FileUp className="w-4 h-4" />
            {savingDs ? 'Caricamento...' : 'Carica Datasheet Ufficiale'}
          </button>
        </form>
      )}

      {/* TAB 4: Procedura Ufficiale Datasheet */}
      {activeTab === 'procedura' && (
        <form
          onSubmit={handleCreateOfficialSolution}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
        >
          <h2 className="font-extrabold text-lg text-slate-900">
            Aggiungi Procedura Ufficiale (Datasheet) a un dispositivo
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dispositivo *
              </label>
              <select
                value={solDeviceId}
                onChange={(e) => setSolDeviceId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    [{d.ambito === 'domestico' ? 'Casa' : 'Azienda'}] {d.nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Livello di rischio *
              </label>
              <select
                value={solRisk}
                onChange={(e) => setSolRisk(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="basso">🟢 Basso (risolvibile in sicurezza)</option>
                <option value="medio">🟡 Medio (richiede attenzione)</option>
                <option value="alto_assistenza">
                  🔴 Alto (alto_assistenza — blocco fai-da-te automatico)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sintomo o codice errore *
              </label>
              <input
                type="text"
                required
                value={solSymptom}
                onChange={(e) => setSolSymptom(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Titolo breve procedura *
              </label>
              <input
                type="text"
                required
                value={solTitle}
                onChange={(e) => setSolTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Passaggi numerati *</label>
              <button
                type="button"
                onClick={() => setSolSteps((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Aggiungi passo
              </button>
            </div>
            {solSteps.map((step, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-violet-100 text-violet-800 text-xs font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={step}
                  onChange={(e) =>
                    setSolSteps((prev) => prev.map((s, i) => (i === idx ? e.target.value : s)))
                  }
                  placeholder={`Passo ${idx + 1}...`}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
                {solSteps.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSolSteps((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={savingSol}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm"
          >
            <BookOpenCheck className="w-4 h-4" />
            {savingSol ? 'Salvataggio...' : 'Pubblica Procedura Ufficiale'}
          </button>
        </form>
      )}

      {/* TAB 5: Moderazione Soluzioni Community */}
      {activeTab === 'community' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="font-extrabold text-lg text-slate-900">
            Moderazione Soluzioni Community ({communitySolutions.length})
          </h2>

          {communitySolutions.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">
              Nessuna soluzione Community presente al momento.
            </p>
          ) : (
            <div className="space-y-3">
              {communitySolutions.map((sol) => (
                <div
                  key={sol.id}
                  className="rounded-2xl border border-amber-200 bg-amber-50/30 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800">
                          {sol.device_nome}
                        </span>
                        <span className="text-xs font-mono text-slate-600">
                          {sol.sintomo_o_codice_errore}
                        </span>
                        <span className="text-xs font-mono font-bold text-amber-800">
                          {sol.success_count}✅ / {sol.fail_count}❌
                        </span>
                      </div>
                      <h3 className="font-bold text-slate-900 mt-1">{sol.titolo_breve}</h3>
                      <p className="text-xs text-slate-500">Autore: {sol.autore_nome}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteSolution(sol)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Rimuovi
                    </button>
                  </div>

                  <ol className="list-decimal pl-5 text-xs sm:text-sm text-slate-700 space-y-1 bg-white p-3 rounded-xl border border-slate-200">
                    {(sol.passi || []).map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modale Modifica Utente */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Modifica Utente #{editingUser.id}</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditUser} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome *</label>
                <input
                  type="text"
                  required
                  value={editingUser.nome}
                  onChange={(e) => setEditingUser((p) => ({ ...p, nome: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={editingUser.email}
                  onChange={(e) => setEditingUser((p) => ({ ...p, email: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ruolo *</label>
                <select
                  value={editingUser.ruolo}
                  onChange={(e) => setEditingUser((p) => ({ ...p, ruolo: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="domestico">🏠 Utente Domestico</option>
                  <option value="operatore">👷 Operatore Aziendale</option>
                  <option value="esperto">🎓 Esperto Aziendale</option>
                  <option value="admin">🛡️ Admin Piattaforma</option>
                </select>
              </div>
              {(editingUser.ruolo === 'operatore' || editingUser.ruolo === 'esperto') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Organizzazione ID
                  </label>
                  <input
                    type="text"
                    value={editingUser.organization_id || 'org_fvg_demo'}
                    onChange={(e) =>
                      setEditingUser((p) => ({ ...p, organization_id: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nuova Password (lascia vuoto per non cambiare)
                </label>
                <input
                  type="password"
                  value={editingUser.newPassword || ''}
                  onChange={(e) => setEditingUser((p) => ({ ...p, newPassword: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={savingEditUser}
                  className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold disabled:opacity-60"
                >
                  {savingEditUser ? 'Salvataggio...' : 'Salva Utente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale Modifica Dispositivo */}
      {editingDevice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                Modifica Dispositivo #{editingDevice.id}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDevice(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditDevice} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome *</label>
                <input
                  type="text"
                  required
                  value={editingDevice.nome}
                  onChange={(e) => setEditingDevice((p) => ({ ...p, nome: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Marca *</label>
                  <input
                    type="text"
                    required
                    value={editingDevice.marca}
                    onChange={(e) => setEditingDevice((p) => ({ ...p, marca: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Modello *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingDevice.modello}
                    onChange={(e) => setEditingDevice((p) => ({ ...p, modello: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Categoria *
                </label>
                <input
                  type="text"
                  required
                  value={editingDevice.categoria}
                  onChange={(e) => setEditingDevice((p) => ({ ...p, categoria: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingDevice(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold disabled:opacity-60"
                >
                  {savingEdit ? 'Salvataggio...' : 'Salva modifiche'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrDevice && <QRModal device={qrDevice} onClose={() => setQrDevice(null)} />}
      {datasheetModal && (
        <DatasheetViewerModal
          device={datasheetModal.device}
          datasheets={datasheetModal.datasheets}
          onClose={() => setDatasheetModal(null)}
          onChanged={loadAllData}
        />
      )}
    </div>
  );
}
