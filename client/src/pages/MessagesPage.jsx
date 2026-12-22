import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Mail,
  Send,
  Inbox,
  Reply,
  Trash2,
  Plus,
  X,
  Lock,
  Cpu,
  Megaphone,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '../api/client';
import { useApp } from '../context/AppContext';

const ROLE_STYLES = {
  admin: 'bg-violet-100 text-violet-800',
  esperto: 'bg-indigo-100 text-indigo-800',
  operatore: 'bg-blue-100 text-blue-800',
  domestico: 'bg-emerald-100 text-emerald-800',
};

export default function MessagesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAuthenticated, isAdmin, ambito, organizationId, refreshUnreadCount } = useApp();

  const [box, setBox] = useState('inbox'); // 'inbox' | 'sent' | 'all'
  const [messages, setMessages] = useState([]);
  const [recipients, setRecipients] = useState([]);
  const [devices, setDevices] = useState([]);
  const [selectedMsg, setSelectedMsg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [sendMode, setSendMode] = useState('single'); // 'single' | 'broadcast' (solo Admin)
  const [recipientId, setRecipientId] = useState('');
  const [broadcastRole, setBroadcastRole] = useState('all');
  const [oggetto, setOggetto] = useState('');
  const [corpo, setCorpo] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [sending, setSending] = useState(false);

  const loadMailbox = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const devUrl = isAdmin
        ? '/api/devices?ambito=all'
        : ambito === 'aziendale'
        ? `/api/devices?ambito=aziendale&organization_id=${encodeURIComponent(
            organizationId || 'org_fvg_demo'
          )}`
        : '/api/devices?ambito=domestico';

      const [msgRes, recRes, devRes] = await Promise.all([
        apiGet(`/api/messages?box=${encodeURIComponent(box)}`),
        apiGet('/api/messages/recipients'),
        apiGet(devUrl),
      ]);

      const list = msgRes.messages || [];
      setMessages(list);
      setRecipients(recRes.recipients || []);
      setDevices(devRes.devices || []);
      refreshUnreadCount();

      // Mantieni selezionato il messaggio se ancora presente
      setSelectedMsg((prev) =>
        prev ? list.find((m) => m.id === prev.id) || list[0] || null : list[0] || null
      );
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isAdmin, ambito, organizationId, box, refreshUnreadCount]);

  useEffect(() => {
    loadMailbox();
  }, [loadMailbox]);

  // Se arrivati con ?to=<userId> (es. da Gestione Utenti in Admin), apre subito il compositore
  useEffect(() => {
    const toParam = searchParams.get('to');
    if (toParam && recipients.length > 0) {
      setSendMode('single');
      setRecipientId(toParam);
      setComposerOpen(true);
      searchParams.delete('to');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, recipients, setSearchParams]);

  async function handleSelectMessage(msg) {
    setSelectedMsg(msg);
    if (!msg.letto && box === 'inbox') {
      try {
        await apiPatch(`/api/messages/${msg.id}/read`, {});
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, letto: true } : m))
        );
        setSelectedMsg({ ...msg, letto: true });
        refreshUnreadCount();
      } catch {
        // ignore
      }
    }
  }

  function openNewComposer() {
    setSendMode('single');
    setRecipientId(recipients[0] ? String(recipients[0].id) : '');
    setOggetto('');
    setCorpo('');
    setDeviceId('');
    setComposerOpen(true);
  }

  function openReply(msg) {
    setSendMode('single');
    setRecipientId(String(msg.sender_id));
    setOggetto(msg.oggetto.startsWith('Re: ') ? msg.oggetto : `Re: ${msg.oggetto}`);
    setCorpo('');
    setDeviceId(msg.device_id ? String(msg.device_id) : '');
    setComposerOpen(true);
  }

  async function handleSend(e) {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    if (!oggetto.trim() || !corpo.trim()) {
      setBanner({ type: 'error', text: 'Inserisci oggetto e testo della mail.' });
      return;
    }
    if (sendMode === 'single' && !recipientId) {
      setBanner({ type: 'error', text: 'Seleziona un destinatario.' });
      return;
    }

    setSending(true);
    try {
      const payload = {
        oggetto: oggetto.trim(),
        corpo: corpo.trim(),
        device_id: deviceId ? Number(deviceId) : null,
      };
      if (isAdmin && sendMode === 'broadcast') {
        payload.broadcast_role = broadcastRole;
      } else {
        payload.recipient_id = Number(recipientId);
      }

      const res = await apiPost('/api/messages', payload);
      setComposerOpen(false);
      setOggetto('');
      setCorpo('');
      setDeviceId('');
      setBanner({
        type: 'success',
        text: res.message || '✅ Messaggio inviato correttamente!',
      });
      loadMailbox();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(msg) {
    if (!window.confirm(`Eliminare la mail "${msg.oggetto}"?`)) return;
    try {
      await apiDelete(`/api/messages/${msg.id}`);
      setSelectedMsg(null);
      setBanner({ type: 'success', text: 'Messaggio eliminato.' });
      loadMailbox();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Posta Interna TechMate — Accesso Richiesto
        </h1>
        <p className="text-sm text-slate-600">
          Effettua il login per inviare e ricevere mail interne con colleghi, esperti aziendali,
          altri utenti Casa o l&apos;Amministratore.
        </p>
        <Link
          to="/login"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
        >
          Vai al Login
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Posta Interna */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Mail className="w-6 h-6 text-blue-600" />
            Posta Interna TechMate
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Canale di comunicazione diretto tra utenti, operatori, esperti e amministratore.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadMailbox}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Aggiorna
          </button>
          <button
            type="button"
            onClick={openNewComposer}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Nuova Mail
          </button>
        </div>
      </div>

      {banner.text && (
        <div
          className={`p-3.5 rounded-2xl border text-sm font-medium flex items-start gap-2 ${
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

      {/* Switch Caselle: In Arrivo / Inviate / Tutte (Admin) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setBox('inbox')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
            box === 'inbox'
              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Inbox className="w-4 h-4" />
          Posta in arrivo
        </button>

        <button
          type="button"
          onClick={() => setBox('sent')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
            box === 'sent'
              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Send className="w-4 h-4" />
          Posta inviata
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setBox('all')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
              box === 'all'
                ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-50'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Tutte le mail (Admin)
          </button>
        )}
      </div>

      {/* Layout Split Casella Postale */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Lista Messaggi */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <p className="p-6 text-sm text-slate-500">Caricamento messaggi...</p>
          ) : messages.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Mail className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-600">
                Nessun messaggio in questa casella.
              </p>
              <button
                type="button"
                onClick={openNewComposer}
                className="text-xs font-bold text-blue-600 hover:underline"
              >
                Scrivi il primo messaggio →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {messages.map((m) => {
                const isSelected = selectedMsg?.id === m.id;
                const isUnread = box === 'inbox' && !m.letto;
                const peerName = box === 'sent' ? `A: ${m.recipient_nome}` : m.sender_nome;
                const peerRole = box === 'sent' ? m.recipient_ruolo : m.sender_ruolo;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMessage(m)}
                    className={`w-full text-left p-4 transition-colors block ${
                      isSelected
                        ? 'bg-blue-50/90 border-l-4 border-l-blue-600'
                        : isUnread
                        ? 'bg-slate-50/90 hover:bg-slate-100/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isUnread && (
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" />
                        )}
                        <span
                          className={`text-xs truncate ${
                            isUnread ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-700'
                          }`}
                        >
                          {peerName}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                            ROLE_STYLES[peerRole] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {peerRole}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {String(m.created_at || '').slice(5, 16)}
                      </span>
                    </div>
                    <p
                      className={`text-sm mt-1 truncate ${
                        isUnread ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-800'
                      }`}
                    >
                      {m.oggetto}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{m.corpo}</p>
                    {m.device_nome && (
                      <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        <Cpu className="w-3 h-3" /> {m.device_nome}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Pannello Lettura Messaggio */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 min-h-[340px] flex flex-col justify-between">
          {!selectedMsg ? (
            <div className="my-auto text-center text-slate-400 space-y-2 py-12">
              <Mail className="w-10 h-10 mx-auto opacity-50" />
              <p className="text-sm">Seleziona un messaggio dall&apos;elenco per leggerlo.</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="pb-4 border-b border-slate-100 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                    {selectedMsg.oggetto}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    {box !== 'sent' && (
                      <button
                        type="button"
                        onClick={() => openReply(selectedMsg)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                      >
                        <Reply className="w-3.5 h-3.5" />
                        Rispondi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(selectedMsg)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Elimina
                    </button>
                  </div>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    <strong>Da:</strong> {selectedMsg.sender_nome} (
                    <code className="font-mono">{selectedMsg.sender_email}</code>){' '}
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                        ROLE_STYLES[selectedMsg.sender_ruolo] || 'bg-slate-100'
                      }`}
                    >
                      {selectedMsg.sender_ruolo}
                    </span>
                  </p>
                  <p>
                    <strong>A:</strong> {selectedMsg.recipient_nome} (
                    <code className="font-mono">{selectedMsg.recipient_email}</code>)
                  </p>
                  <p className="text-slate-400 font-mono text-[11px]">{selectedMsg.created_at}</p>
                </div>

                {selectedMsg.device_id && selectedMsg.device_nome && (
                  <Link
                    to={`/diagnosi/${selectedMsg.device_id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-700 text-xs font-semibold transition-colors"
                  >
                    <Cpu className="w-3.5 h-3.5 text-blue-600" />
                    Dispositivo collegato: {selectedMsg.device_nome} → Apri Diagnosi
                  </Link>
                )}
              </div>

              <div className="whitespace-pre-wrap text-sm text-slate-800 leading-relaxed bg-slate-50/70 rounded-xl p-4 border border-slate-200">
                {selectedMsg.corpo}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modale Compositore Nuova Mail */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full my-6 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900">Nuova Mail Interna</h3>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSend} className="p-5 space-y-4">
              {/* Opzione Broadcast esclusiva per Admin */}
              {isAdmin && (
                <div className="grid grid-cols-2 gap-2 bg-violet-50 p-1 rounded-xl border border-violet-200">
                  <button
                    type="button"
                    onClick={() => setSendMode('single')}
                    className={`py-2 rounded-lg text-xs font-bold transition-all ${
                      sendMode === 'single'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-violet-700'
                    }`}
                  >
                    Singolo destinatario
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendMode('broadcast')}
                    className={`inline-flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-bold transition-all ${
                      sendMode === 'broadcast'
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'text-violet-700'
                    }`}
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    Broadcast (Admin)
                  </button>
                </div>
              )}

              {isAdmin && sendMode === 'broadcast' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Invia comunicazione a: *
                  </label>
                  <select
                    value={broadcastRole}
                    onChange={(e) => setBroadcastRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="all">🌐 Tutti gli utenti della piattaforma</option>
                    <option value="domestico">🏠 Solo utenti Domestici (Casa)</option>
                    <option value="operatore">👷 Solo Operatori Aziendali</option>
                    <option value="esperto">🎓 Solo Esperti Aziendali</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Destinatario *
                  </label>
                  <select
                    required
                    value={recipientId}
                    onChange={(e) => setRecipientId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">— Seleziona un destinatario —</option>
                    {recipients.map((u) => (
                      <option key={u.id} value={u.id}>
                        [{u.ruolo.toUpperCase()}] {u.nome} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Dispositivo / Macchinario collegato (opzionale)
                </label>
                <select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Nessun dispositivo specifico</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nome} ({d.modello})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Oggetto *
                </label>
                <input
                  type="text"
                  required
                  value={oggetto}
                  onChange={(e) => setOggetto(e.target.value)}
                  placeholder="es. Richiesta aggiunta modello / Aggiornamento Pompa C-01"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Messaggio *
                </label>
                <textarea
                  rows={5}
                  required
                  value={corpo}
                  onChange={(e) => setCorpo(e.target.value)}
                  placeholder="Scrivi qui il tuo messaggio..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {sending ? 'Invio...' : 'Invia Mail'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
