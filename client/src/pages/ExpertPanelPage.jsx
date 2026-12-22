import React, { useCallback, useEffect, useState } from 'react';
import {
  GraduationCap,
  Lightbulb,
  CheckSquare,
  FileUp,
  Plus,
  Trash2,
  Check,
  X,
  Upload,
  Lock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { apiGet, apiPatch, apiPost, apiPostForm } from '../api/client';
import { useApp } from '../context/AppContext';

export default function ExpertPanelPage() {
  const {
    ambito,
    ruolo,
    isAdmin,
    organizationId,
    organizationName,
    currentUser,
    selectAziendaMode,
  } = useApp();

  const [activeTab, setActiveTab] = useState('dritta');
  const [devices, setDevices] = useState([]);
  const [pendingSolutions, setPendingSolutions] = useState([]);
  const [approvedSolutions, setApprovedSolutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState({ type: '', text: '' });

  // Form Nuova Dritta dal Campo
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [sintomo, setSintomo] = useState('');
  const [titolo, setTitolo] = useState('');
  const [rischio, setRischio] = useState('basso');
  const [passi, setPassi] = useState(['', '']);
  const [autore, setAutore] = useState('Ing. Elena De Luca (Tecnico Senior)');
  const [savingSol, setSavingSol] = useState(false);

  // Form Upload Datasheet
  const [dsDeviceId, setDsDeviceId] = useState('');
  const [dsTitle, setDsTitle] = useState('');
  const [dsText, setDsText] = useState('');
  const [dsPdf, setDsPdf] = useState(null);
  const [savingDs, setSavingDs] = useState(false);

  const hasAccess = isAdmin || (ambito === 'aziendale' && ruolo === 'esperto');

  const loadData = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    try {
      const org = organizationId || 'org_fvg_demo';
      const [devRes, pendingRes, approvedRes] = await Promise.all([
        apiGet(`/api/devices?ambito=aziendale&organization_id=${encodeURIComponent(org)}`),
        apiGet(
          `/api/solutions?organization_id=${encodeURIComponent(org)}&stato_validazione=in_attesa`
        ),
        apiGet(
          `/api/solutions?organization_id=${encodeURIComponent(org)}&stato_validazione=approvata`
        ),
      ]);

      const devList = devRes.devices || [];
      setDevices(devList);
      setPendingSolutions(pendingRes.solutions || []);
      setApprovedSolutions(approvedRes.solutions || []);

      if (devList.length > 0) {
        setSelectedDeviceId((prev) => prev || String(devList[0].id));
        setDsDeviceId((prev) => prev || String(devList[0].id));
      }
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [hasAccess, organizationId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (currentUser?.nome && ruolo === 'esperto') {
      setAutore(`${currentUser.nome} (Tecnico Senior)`);
    }
  }, [currentUser, ruolo]);

  if (!hasAccess) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Pannello riservato al ruolo Esperto Aziendale
        </h1>
        <p className="text-sm text-slate-600">
          In modalità demo puoi passare subito al profilo{' '}
          <strong>TechMate Azienda — Esperto (Ing. Elena De Luca)</strong> con un solo clic.
        </p>
        <button
          type="button"
          onClick={() => selectAziendaMode('esperto')}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm"
        >
          <GraduationCap className="w-4 h-4" />
          Passa a TechMate Azienda (Esperto)
        </button>
      </div>
    );
  }

  async function handleCreateSolution(e) {
    e.preventDefault();
    setBannerMsg({ type: '', text: '' });
    const cleanSteps = passi.map((p) => p.trim()).filter(Boolean);
    if (!selectedDeviceId || !sintomo.trim() || !titolo.trim() || cleanSteps.length === 0) {
      setBannerMsg({
        type: 'error',
        text: 'Compila macchinario, sintomo/codice errore, titolo e almeno un passo numerato.',
      });
      return;
    }

    setSavingSol(true);
    try {
      await apiPost('/api/solutions', {
        device_id: Number(selectedDeviceId),
        sintomo_o_codice_errore: sintomo.trim(),
        titolo_breve: titolo.trim(),
        passi: cleanSteps,
        livello_rischio: rischio,
        autore_nome: autore.trim() || 'Esperto Aziendale',
        organization_id: organizationId || 'org_fvg_demo',
        origine: 'esperto',
      });
      setSintomo('');
      setTitolo('');
      setPassi(['', '']);
      setRischio('basso');
      setBannerMsg({
        type: 'success',
        text: '✅ Dritta dal campo salvata e validata! È già attiva nel motore di diagnosi aziendale.',
      });
      loadData();
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setSavingSol(false);
    }
  }

  async function handleValidate(solutionId, azione) {
    setBannerMsg({ type: '', text: '' });
    try {
      await apiPatch(`/api/solutions/${solutionId}/validate`, {
        azione,
        organization_id: organizationId || 'org_fvg_demo',
      });
      setBannerMsg({
        type: 'success',
        text:
          azione === 'approva'
            ? '✅ Procedura approvata e resa subito disponibile agli operatori con badge Esperto.'
            : 'Procedura rifiutata e rimossa dalla coda di validazione.',
      });
      loadData();
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    }
  }

  async function handleUploadDatasheet(e) {
    e.preventDefault();
    setBannerMsg({ type: '', text: '' });
    if (!dsDeviceId || (!dsPdf && !dsText.trim())) {
      setBannerMsg({
        type: 'error',
        text: 'Seleziona un macchinario e allega un PDF oppure inserisci il testo estratto.',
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
      setBannerMsg({
        type: 'success',
        text: res.warning
          ? `✅ Datasheet caricato (${res.warning})`
          : '✅ Datasheet caricato ed indicizzato correttamente per diagnosi e "Come si usa?".',
      });
      loadData();
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    } finally {
      setSavingDs(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Pannello Esperto */}
      <div className="bg-gradient-to-r from-indigo-700 to-blue-700 text-white rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-full">
              <GraduationCap className="w-3.5 h-3.5" />
              Know-How Senior • {organizationName}
            </span>
            <h1 className="text-2xl font-extrabold mt-2">Pannello Esperto Aziendale</h1>
            <p className="text-sm text-blue-100 mt-0.5">
              Trasforma l&apos;esperienza sul campo in procedure validate, approva proposte degli
              operatori e aggiorna i datasheet dei macchinari.
            </p>
          </div>
          <div className="bg-white/10 rounded-xl px-4 py-2.5 text-right border border-white/15">
            <p className="text-[11px] uppercase tracking-wider text-blue-100">In attesa</p>
            <p className="text-2xl font-extrabold">{pendingSolutions.length}</p>
          </div>
        </div>
      </div>

      {/* Messaggi feedback */}
      {bannerMsg.text && (
        <div
          className={`p-4 rounded-2xl border text-sm font-medium flex items-start gap-2 ${
            bannerMsg.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          {bannerMsg.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{bannerMsg.text}</span>
        </div>
      )}

      {/* Tabs Pannello Esperto */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('dritta')}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold border transition-all ${
            activeTab === 'dritta'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          Nuova Dritta dal Campo
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('validazione')}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold border transition-all ${
            activeTab === 'validazione'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          Validazione Procedure
          {pendingSolutions.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                activeTab === 'validazione'
                  ? 'bg-white text-indigo-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingSolutions.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('datasheet')}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold border transition-all ${
            activeTab === 'datasheet'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <FileUp className="w-4 h-4" />
          Carica Datasheet
        </button>
      </div>

      {/* TAB 1: Nuova Dritta dal Campo */}
      {activeTab === 'dritta' && (
        <form
          onSubmit={handleCreateSolution}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
        >
          <h2 className="font-extrabold text-lg text-slate-900">
            Inserisci nuova &quot;Dritta dal campo / Soluzione esperto&quot;
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Macchinario *
              </label>
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome} ({d.modello})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Livello di rischio *
              </label>
              <select
                value={rischio}
                onChange={(e) => setRischio(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="basso">🟢 Basso — Operatore autonomo</option>
                <option value="medio">🟡 Medio — Richiede DPI / attenzione</option>
                <option value="alto_assistenza">
                  🔴 Alto (alto_assistenza) — Blocca fai-da-te e invia a manutenzione
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Codice errore o sintomo *
              </label>
              <input
                type="text"
                required
                value={sintomo}
                onChange={(e) => setSintomo(e.target.value)}
                placeholder="es. E-TEMP-01 Sovratemperatura / Vibrazione anomala"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Titolo breve della dritta *
              </label>
              <input
                type="text"
                required
                value={titolo}
                onChange={(e) => setTitolo(e.target.value)}
                placeholder="es. Controllo valvola sfiato e serraggio sonda PT100"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Passi operativi numerati *
              </label>
              <button
                type="button"
                onClick={() => setPassi((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Aggiungi passo
              </button>
            </div>
            <div className="space-y-2">
              {passi.map((step, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={step}
                    onChange={(e) =>
                      setPassi((prev) => prev.map((s, i) => (i === idx ? e.target.value : s)))
                    }
                    placeholder={`Passo operativo ${idx + 1}...`}
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {passi.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPassi((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Autore / Tecnico Senior
            </label>
            <input
              type="text"
              value={autore}
              onChange={(e) => setAutore(e.target.value)}
              className="w-full sm:w-96 px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={savingSol}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm disabled:opacity-60"
          >
            <Lightbulb className="w-4 h-4" />
            {savingSol ? 'Salvataggio...' : 'Salva e Valida Soluzione Esperto'}
          </button>
        </form>
      )}

      {/* TAB 2: Validazione Procedure in Attesa */}
      {activeTab === 'validazione' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h2 className="font-extrabold text-lg text-slate-900">
              Proposte in attesa di validazione ({pendingSolutions.length})
            </h2>

            {loading ? (
              <p className="text-sm text-slate-500">Caricamento...</p>
            ) : pendingSolutions.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-sm text-slate-600">
                🎉 Nessuna procedura in attesa di revisione! Tutte le proposte sono state gestite.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingSolutions.map((sol) => (
                  <div
                    key={sol.id}
                    className="rounded-2xl border-2 border-amber-200 bg-amber-50/40 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-blue-100 text-blue-800">
                            {sol.device_nome}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg text-xs font-mono bg-white border border-slate-200 text-slate-700">
                            {sol.sintomo_o_codice_errore}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-amber-100 text-amber-800">
                            Rischio: {sol.livello_rischio}
                          </span>
                        </div>
                        <h3 className="font-extrabold text-base text-slate-900 mt-1.5">
                          {sol.titolo_breve}
                        </h3>
                        <p className="text-xs text-slate-500">Proposta da: {sol.autore_nome}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleValidate(sol.id, 'approva')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                        >
                          <Check className="w-4 h-4" />
                          Approva
                        </button>
                        <button
                          type="button"
                          onClick={() => handleValidate(sol.id, 'rifiuta')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs"
                        >
                          <X className="w-4 h-4" />
                          Rifiuta
                        </button>
                      </div>
                    </div>

                    <ol className="list-decimal pl-5 text-sm text-slate-700 space-y-1 bg-white p-3.5 rounded-xl border border-slate-200">
                      {(sol.passi || []).map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Archivio procedure aziendali già validate */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="font-bold text-sm uppercase tracking-wide text-slate-500">
              Procedure aziendali attive ({approvedSolutions.length})
            </h3>
            <div className="divide-y divide-slate-100">
              {approvedSolutions.map((sol) => (
                <div
                  key={sol.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="font-bold text-slate-900">{sol.titolo_breve}</p>
                    <p className="text-xs text-slate-500">
                      {sol.device_nome} • <span className="font-mono">{sol.sintomo_o_codice_errore}</span> •{' '}
                      {sol.autore_nome}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold ${
                        sol.livello_rischio === 'alto_assistenza'
                          ? 'bg-red-100 text-red-700'
                          : sol.origine === 'ufficiale_datasheet'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {sol.livello_rischio === 'alto_assistenza'
                        ? 'Alto Rischio (Bloccata)'
                        : sol.trust_label}
                    </span>
                    <span className="font-mono text-slate-500">
                      {sol.success_count}✅ / {sol.fail_count}❌
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Carica Datasheet */}
      {activeTab === 'datasheet' && (
        <form
          onSubmit={handleUploadDatasheet}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
        >
          <h2 className="font-extrabold text-lg text-slate-900">
            Carica nuovo Datasheet tecnico (PDF + testo indicizzato)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Macchinario aziendale *
              </label>
              <select
                value={dsDeviceId}
                onChange={(e) => setDsDeviceId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome} ({d.modello})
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
                placeholder="es. Addendum Manutenzione Valvole Rev. 3"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              File PDF Datasheet (estrazione automatica testo tramite pdf-parse)
            </label>
            <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 bg-slate-50 cursor-pointer text-sm text-slate-600">
              <Upload className="w-4 h-4 text-indigo-600" />
              <span>
                {dsPdf ? `File selezionato: ${dsPdf.name}` : 'Seleziona un file PDF da caricare'}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => setDsPdf(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Testo estratto / estratti manuali integrativi
            </label>
            <textarea
              rows={5}
              value={dsText}
              onChange={(e) => setDsText(e.target.value)}
              placeholder="Inserisci o integra parametri nominali, istruzioni d'uso o codici allarme..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={savingDs}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm disabled:opacity-60"
          >
            <FileUp className="w-4 h-4" />
            {savingDs ? 'Caricamento ed estrazione...' : 'Salva Datasheet'}
          </button>
        </form>
      )}
    </div>
  );
}
