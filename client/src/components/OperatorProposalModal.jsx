import React, { useState } from 'react';
import { X, Send, Plus, Trash2, AlertCircle, HardHat } from 'lucide-react';
import { apiPost } from '../api/client';

/**
 * Modale aziendale (Operatore -> Esperto):
 * consente a un operatore di proporre una nota/procedura dal campo in stato "in_attesa",
 * pronta per essere approvata o rifiutata dal Tecnico Senior nel Pannello Esperto.
 */
export default function OperatorProposalModal({
  device,
  defaultSymptom = '',
  onClose,
  onSubmitted,
}) {
  const [sintomo, setSintomo] = useState(defaultSymptom);
  const [titolo, setTitolo] = useState('');
  const [rischio, setRischio] = useState('basso');
  const [passi, setPassi] = useState(['', '']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const validSteps = passi.map((p) => p.trim()).filter(Boolean);
    if (!sintomo.trim() || !titolo.trim() || validSteps.length === 0) {
      setError('Compila codice/sintomo, titolo breve e almeno un passaggio operativo.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiPost('/api/diagnosis/operator-proposal', {
        device_id: device.id,
        sintomo_o_codice_errore: sintomo.trim(),
        titolo_breve: titolo.trim(),
        livello_rischio: rischio,
        passi: validSteps,
      });
      onSubmitted(res.solution);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full my-6 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-blue-50/70">
          <div className="flex items-center gap-2">
            <HardHat className="w-5 h-5 text-blue-700" />
            <div>
              <h3 className="font-bold text-slate-900">
                Proponi Nota dal Campo all&apos;Esperto
              </h3>
              <p className="text-xs text-slate-600">
                Macchinario: <strong>{device.nome}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
            La procedura verrà inviata in stato <strong>In attesa di validazione</strong> nel{' '}
            <strong>Pannello Esperto</strong>. Solo dopo l&apos;approvazione del tecnico senior
            comparirà tra le soluzioni validate aziendali.
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Codice errore o sintomo *
            </label>
            <input
              type="text"
              required
              value={sintomo}
              onChange={(e) => setSintomo(e.target.value)}
              placeholder="es. E-FLOW-02 / Rumore cavitazione a caldo"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Titolo breve della procedura proposta *
            </label>
            <input
              type="text"
              required
              value={titolo}
              onChange={(e) => setTitolo(e.target.value)}
              placeholder="es. Controllo guarnizione flangia aspirazione"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Livello di rischio stimato
            </label>
            <select
              value={rischio}
              onChange={(e) => setRischio(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="basso">🟢 Basso — Operatore autonomo</option>
              <option value="medio">🟡 Medio — Richiede DPI / cautela</option>
              <option value="alto_assistenza">
                🔴 Alto — Richiede manutenzione certificata
              </option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Passi operativi riscontrati sul campo *
              </label>
              <button
                type="button"
                onClick={() => setPassi((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Aggiungi passo
              </button>
            </div>
            <div className="space-y-2">
              {passi.map((step, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-800 text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={step}
                    onChange={(e) =>
                      setPassi((prev) => prev.map((s, i) => (i === idx ? e.target.value : s)))
                    }
                    placeholder={`Descrivi il passo ${idx + 1}...`}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Invio...' : "Invia all'Esperto"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
