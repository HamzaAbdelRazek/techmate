import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  QrCode,
  FileText,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Zap,
  Shield,
  Plus,
  Check,
  Trash2,
  Library,
  House,
  ShieldCheck,
  LogIn,
  Tag,
  Pencil,
} from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '../api/client';
import { useApp, PLC_ALERT_PRESETS } from '../context/AppContext';
import QRModal from '../components/QRModal';
import DatasheetViewerModal from '../components/DatasheetViewerModal';

export default function DevicesPage() {
  const navigate = useNavigate();
  const {
    ambito,
    isAuthenticated,
    isAdmin,
    organizationId,
    organizationName,
    activeAlerts,
    triggerSimulatedAlert,
    simulatingAlert,
    loginAsDemoRole,
  } = useApp();

  const isAzienda = ambito === 'aziendale';

  // In modalità Casa: due tab chiare -> 'miei' ("I Miei Dispositivi") | 'catalogo' ("Scegli dal Catalogo")
  const [casaTab, setCasaTab] = useState('miei');

  const [myDevices, setMyDevices] = useState([]);
  const [catalogDevices, setCatalogDevices] = useState([]);
  const [corpDevices, setCorpDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busyDeviceId, setBusyDeviceId] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tutte');

  const [qrDevice, setQrDevice] = useState(null);
  const [datasheetModal, setDatasheetModal] = useState(null);
  const [editingNicknameId, setEditingNicknameId] = useState(null);
  const [nicknameDraft, setNicknameDraft] = useState('');

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isAzienda) {
        const qs = new URLSearchParams({ ambito: 'aziendale' });
        if (organizationId) qs.set('organization_id', organizationId);
        const data = await apiGet(`/api/devices?${qs.toString()}`);
        setCorpDevices(data.devices || []);
      } else {
        const [catalogRes, mineRes] = await Promise.all([
          apiGet('/api/devices?ambito=domestico'),
          isAuthenticated
            ? apiGet('/api/devices?ambito=domestico&mine=true')
            : Promise.resolve({ devices: [] }),
        ]);
        setCatalogDevices(catalogRes.devices || []);
        setMyDevices(mineRes.devices || []);
      }
    } catch (err) {
      setError(err.message || 'Errore nel caricamento dei dispositivi.');
    } finally {
      setLoading(false);
    }
  }, [isAzienda, organizationId, isAuthenticated]);

  useEffect(() => {
    loadDevices();
    setSelectedCategory('Tutte');
  }, [loadDevices]);

  useEffect(() => {
    if (isAzienda) loadDevices();
  }, [activeAlerts.length, isAzienda, loadDevices]);

  // Se l'utente domestico non è ancora loggato, mostra subito il Catalogo così vede la lista
  useEffect(() => {
    if (!isAzienda && !isAuthenticated) {
      setCasaTab('catalogo');
    }
  }, [isAzienda, isAuthenticated]);

  const activeList = useMemo(() => {
    if (isAzienda) return corpDevices;
    return casaTab === 'miei' ? myDevices : catalogDevices;
  }, [isAzienda, corpDevices, casaTab, myDevices, catalogDevices]);

  const categories = useMemo(() => {
    const set = new Set(activeList.map((d) => d.categoria));
    return ['Tutte', ...Array.from(set)];
  }, [activeList]);

  const filteredDevices = useMemo(() => {
    return activeList.filter((d) => {
      const catOk = selectedCategory === 'Tutte' || d.categoria === selectedCategory;
      const q = searchTerm.trim().toLowerCase();
      const searchOk =
        !q ||
        d.nome.toLowerCase().includes(q) ||
        d.marca.toLowerCase().includes(q) ||
        d.modello.toLowerCase().includes(q) ||
        d.categoria.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [activeList, selectedCategory, searchTerm]);

  async function handleSelectFromCatalog(device) {
    setError('');
    setBusyDeviceId(device.id);
    try {
      if (!isAuthenticated) {
        await loginAsDemoRole('domestico');
      }
      await apiPost('/api/devices/my-devices', { device_id: device.id });
      setToast(`✅ "${device.nome}" aggiunto ai tuoi dispositivi!`);
      setTimeout(() => setToast(''), 3500);
      await loadDevices();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyDeviceId(null);
    }
  }

  async function handleRemoveFromMine(device) {
    setError('');
    setBusyDeviceId(device.id);
    try {
      await apiDelete(`/api/devices/my-devices/${device.id}`);
      setToast(`"${device.nome}" rimosso da I Miei Dispositivi (resta nel catalogo).`);
      setTimeout(() => setToast(''), 3500);
      await loadDevices();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyDeviceId(null);
    }
  }

  async function handleSaveNickname(deviceId) {
    setBusyDeviceId(deviceId);
    setError('');
    try {
      await apiPatch(`/api/devices/my-devices/${deviceId}`, {
        nickname: nicknameDraft.trim(),
      });
      setEditingNicknameId(null);
      setToast('✅ Etichetta stanza/nome aggiornata!');
      setTimeout(() => setToast(''), 3000);
      await loadDevices();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyDeviceId(null);
    }
  }

  async function openDatasheetViewer(device) {
    try {
      const detail = await apiGet(`/api/devices/${device.id}`);
      setDatasheetModal({ device, datasheets: detail.datasheets || [] });
    } catch (err) {
      setError(err.message);
    }
  }

  function renderStatusBadge(stato) {
    if (stato === 'allarme') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-red-100 text-red-700 border border-red-300 animate-pulse">
          <AlertTriangle className="w-3.5 h-3.5" />
          ALLARME
        </span>
      );
    }
    if (stato === 'pre_allarme') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
          <Clock className="w-3.5 h-3.5" />
          PRE-ALLARME
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Operativo
      </span>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header sezione */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-slate-900">
              {isAzienda
                ? 'Macchinari & Impianti'
                : casaTab === 'miei'
                ? 'I Miei Dispositivi Casa'
                : 'Catalogo Dispositivi Domestici'}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                isAzienda
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {activeList.length}
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-0.5">
            {isAzienda
              ? `Ambiente isolato: ${organizationName} — scansiona il QR o avvia una diagnosi guidata.`
              : casaTab === 'miei'
              ? 'I dispositivi scelti dal catalogo certificato TechMate (datasheet ufficiali in sola lettura).'
              : 'Scegli dalla lista ufficiale gestita dall\'Admin gli elettrodomestici che possiedi in casa.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAzienda && (
            <button
              type="button"
              disabled={simulatingAlert}
              onClick={() => triggerSimulatedAlert(PLC_ALERT_PRESETS[0])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              <Zap className="w-4 h-4" />
              Simula allarme PLC
            </button>
          )}

          {/* Solo l'Admin vede il link per aggiungere nuovi dispositivi al catalogo */}
          {isAdmin ? (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              Gestisci / Aggiungi in Admin
            </Link>
          ) : !isAzienda ? (
            <button
              type="button"
              onClick={() => setCasaTab(casaTab === 'miei' ? 'catalogo' : 'miei')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm"
            >
              {casaTab === 'miei' ? (
                <>
                  <Library className="w-4 h-4" />
                  Scegli dal Catalogo ({catalogDevices.length})
                </>
              ) : (
                <>
                  <House className="w-4 h-4" />
                  Torna a I Miei Dispositivi ({myDevices.length})
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabs dedicate TechMate Casa: I Miei Dispositivi vs Catalogo Dispositivi */}
      {!isAzienda && (
        <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setCasaTab('miei');
              setSelectedCategory('Tutte');
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all ${
              casaTab === 'miei'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <House className="w-4 h-4" />
            <span>I Miei Dispositivi</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                casaTab === 'miei'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {myDevices.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCasaTab('catalogo');
              setSelectedCategory('Tutte');
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all ${
              casaTab === 'catalogo'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Library className="w-4 h-4" />
            <span>Catalogo Dispositivi</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                casaTab === 'catalogo'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {catalogDevices.length}
            </span>
          </button>
        </div>
      )}

      {/* Nota informativa su chi gestisce catalogo e datasheet */}
      {!isAzienda && !isAdmin && (
        <div className="rounded-2xl bg-slate-100 border border-slate-200 px-4 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>
            ℹ️ I dispositivi e i datasheet ufficiali sono caricati e verificati dall&apos;
            <strong>Amministratore</strong>. Scegli liberamente i tuoi elettrodomestici dal{' '}
            <strong>Catalogo Dispositivi</strong>.
          </span>
          {!isAuthenticated && (
            <Link
              to="/login"
              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
            >
              <LogIn className="w-3.5 h-3.5" /> Accedi per salvare i tuoi dispositivi
            </Link>
          )}
        </div>
      )}

      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold">
          {toast}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Barra di ricerca e filtri categoria */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cerca per nome, marca, modello o categoria..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === cat
                  ? isAzienda
                    ? 'bg-blue-600 text-white'
                    : 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Griglia Dispositivi */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 rounded-2xl bg-white border border-slate-200 animate-pulse p-5"
            />
          ))}
        </div>
      ) : filteredDevices.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <Cpu className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-slate-700 font-semibold">
            {!isAzienda && casaTab === 'miei'
              ? 'Non hai ancora selezionato alcun dispositivo domestico.'
              : 'Nessun dispositivo trovato con questi filtri.'}
          </p>
          {!isAzienda && casaTab === 'miei' && (
            <button
              type="button"
              onClick={() => setCasaTab('catalogo')}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              <Library className="w-4 h-4" />
              Scegli dal Catalogo Dispositivi
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDevices.map((device) => {
            const isCatalogView = !isAzienda && casaTab === 'catalogo';
            const isBusy = busyDeviceId === device.id;

            return (
              <article
                key={device.id}
                className={`bg-white rounded-2xl border shadow-xs hover:shadow-md transition-all p-5 flex flex-col justify-between ${
                  device.stato_corrente === 'allarme'
                    ? 'border-red-400 ring-2 ring-red-100'
                    : device.stato_corrente === 'pre_allarme'
                    ? 'border-amber-400 ring-2 ring-amber-50'
                    : isCatalogView && device.is_selected
                    ? 'border-emerald-300 bg-emerald-50/20'
                    : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-600">
                      {device.categoria}
                    </span>
                    {isCatalogView && device.is_selected ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <Check className="w-3.5 h-3.5" />
                        Nei tuoi dispositivi
                      </span>
                    ) : (
                      renderStatusBadge(device.stato_corrente)
                    )}
                  </div>

                  <h2 className="font-extrabold text-lg text-slate-900 leading-snug">
                    {!isAzienda && device.nickname ? device.nickname : device.nome}
                  </h2>
                  {!isAzienda && device.nickname && (
                    <p className="text-xs text-emerald-700 font-semibold mt-0.5">
                      Modello: {device.nome}
                    </p>
                  )}
                  <p className="text-xs text-slate-500 font-mono mt-1">
                    {device.marca} • {device.modello} • ID #{device.id}
                  </p>

                  {/* Etichetta personalizzata stanza/nome per i dispositivi dell'utente Casa */}
                  {!isAzienda && !isCatalogView && (
                    <div className="mt-2.5">
                      {editingNicknameId === device.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveNickname(device.id);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            maxLength={60}
                            value={nicknameDraft}
                            onChange={(e) => setNicknameDraft(e.target.value)}
                            placeholder="es. Lavatrice Lavanderia, TV Salotto"
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                          >
                            Salva
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNicknameId(null)}
                            className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold"
                          >
                            ✕
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNicknameId(device.id);
                            setNicknameDraft(device.nickname || '');
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-700 transition-colors"
                        >
                          {device.nickname ? (
                            <>
                              <Pencil className="w-3 h-3" /> Modifica stanza/nome
                            </>
                          ) : (
                            <>
                              <Tag className="w-3 h-3" /> Aggiungi stanza / nome (es. Cucina)
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
                      <FileText className="w-3.5 h-3.5 text-blue-600" />
                      {device.datasheets_count || 0} datasheet
                    </span>
                    <span className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
                      <Shield className="w-3.5 h-3.5 text-emerald-600" />
                      {device.solutions_count || 0} procedure
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
                  {isCatalogView ? (
                    <>
                      {device.is_selected ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/diagnosi/${device.id}`)}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                        >
                          Apri Diagnosi Guidata
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSelectFromCatalog(device)}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs disabled:opacity-60"
                        >
                          <Plus className="w-4 h-4" />
                          {isBusy ? 'Aggiunta...' : 'Aggiungi ai miei dispositivi'}
                        </button>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openDatasheetViewer(device)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Datasheet
                        </button>
                        {device.is_selected ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveFromMine(device)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Rimuovi
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setQrDevice(device)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            QR Code
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate(`/diagnosi/${device.id}`)}
                        className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white shadow-xs transition-colors ${
                          device.stato_corrente === 'allarme'
                            ? 'bg-red-600 hover:bg-red-700'
                            : isAzienda
                            ? 'bg-blue-600 hover:bg-blue-700'
                            : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        {device.stato_corrente === 'allarme'
                          ? 'Risolvi Allarme Ora'
                          : 'Avvia Diagnosi Guidata'}
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <div
                        className={`grid gap-2 ${!isAzienda ? 'grid-cols-3' : 'grid-cols-2'}`}
                      >
                        <button
                          type="button"
                          onClick={() => setQrDevice(device)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          QR
                        </button>
                        <button
                          type="button"
                          onClick={() => openDatasheetViewer(device)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Manuale
                        </button>
                        {!isAzienda && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveFromMine(device)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold"
                            title="Rimuovi dalla tua lista"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Rimuovi
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {qrDevice && <QRModal device={qrDevice} onClose={() => setQrDevice(null)} />}

      {datasheetModal && (
        <DatasheetViewerModal
          device={datasheetModal.device}
          datasheets={datasheetModal.datasheets}
          onClose={() => setDatasheetModal(null)}
        />
      )}
    </div>
  );
}
