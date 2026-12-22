import React, { useState } from 'react';
import { X, Users, Plus, Trash2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { apiPost } from '../api/client';

export default function CommunitySolutionModal({ device, defaultSymptom = '', onClose, onSaved }) {
  const [sintomo, setSintomo] = useState(defaultSymptom);
  const [titolo, setTitolo] = useState('');
  const [passi, setPassi] = useState(['', '']);
  const [autore, setAutore] = useState('Utente Community Anonimo');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const updateStep = (index, value) => {
    setPassi((prev) => prev.map((s, i) => (i === index ? value : s)));
  };

  const addStep = () => setPassi((prev) => [...prev, '']);
  const removeStep = (index) => {
    if (passi.length <= 1) return;
    setPassi((prev) => prev.filter((_, i) => i !== index));
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const validSteps = passi.map((s) => s.trim()).filter(Boolean);
    if (!sintomo.trim() || !titolo.trim() || validSteps.length === 0) {
      setError('Compila sintomo, titolo breve e almeno un passo operativo.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiPost('/api/diagnosis/community-solution', {
        device_id: device.id,
        sintomo_o_codice_errore: sintomo.trim(),
        titolo_breve: titolo.trim(),
        passi: validSteps,
        autore_nome: autore.trim() || 'Utente Community Anonimo',
      });
      onSaved(data.solution);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full my-6 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/70">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="font-bold text-slate-900">Condividi Soluzione Community</h3>
              <p className="text-xs text-slate-600">
                Aiuta altri utenti di <strong>{device.nome}</strong> in forma anonima.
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
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Prima del salvataggio, TechMate applica automaticamente il{' '}
            <strong>controllo di sicurezza deterministico</strong> per impedire la pubblicazione
            di interventi ad alto rischio (alta tensione, gas, refrigerante, guasti interni).
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sintomo o codice errore risolto *
            </label>
            <input
              type="text"
              required
              value={sintomo}
              onChange={(e) => setSintomo(e.target.value)}
              placeholder="es. Scarico lento / blocco porta"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Titolo breve della soluzione *
            </label>
            <input
              type="text"
              required
              value={titolo}
              onChange={(e) => setTitolo(e.target.value)}
              placeholder="es. Pulizia guarnizione e reset programma"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Passaggi chiari e sicuri *
              </label>
              <button
                type="button"
                onClick={addStep}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Aggiungi passo
              </button>
            </div>
            <div className="space-y-2">
              {passi.map((step, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={step}
                    onChange={(e) => updateStep(idx, e.target.value)}
                    placeholder={`Descrivi il passo ${idx + 1}...`}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {passi.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeStep(idx)}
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
              Nome o pseudonimo anonimo
            </label>
            <input
              type="text"
              value={autore}
              onChange={(e) => setAutore(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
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
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Verifica sicurezza...' : 'Pubblica in Community'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
