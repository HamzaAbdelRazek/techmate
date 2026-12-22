import React, { useState } from 'react';
import { X, FileText, Download, Calendar, Trash2 } from 'lucide-react';
import { apiDelete } from '../api/client';
import { useApp } from '../context/AppContext';

export default function DatasheetViewerModal({
  device,
  datasheets = [],
  onClose,
  onChanged,
}) {
  const { isAdmin } = useApp();
  const [list, setList] = useState(datasheets);
  const [deletingId, setDeletingId] = useState(null);
  const [err, setErr] = useState('');

  if (!device) return null;

  async function handleDelete(ds) {
    if (!window.confirm(`Eliminare il datasheet "${ds.titolo_documento}"?`)) return;
    setDeletingId(ds.id);
    setErr('');
    try {
      await apiDelete(`/api/devices/${device.id}/datasheets/${ds.id}`);
      setList((prev) => prev.filter((item) => item.id !== ds.id));
      onChanged?.();
    } catch (e) {
      setErr(e.message);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full my-6 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="font-bold text-slate-900">Datasheet — {device.nome}</h3>
              <p className="text-xs text-slate-500">
                {device.marca} • {device.modello}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[75vh] overflow-y-auto space-y-4">
          {err && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {err}
            </div>
          )}

          {list.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">
              Nessun datasheet associato a questo dispositivo.
            </p>
          ) : (
            list.map((ds) => (
              <div
                key={ds.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{ds.titolo_documento}</h4>
                    <p className="text-[11px] text-slate-500 inline-flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3" /> Caricato: {ds.data_caricamento}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ds.file_pdf_url && (
                      <a
                        href={ds.file_pdf_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Apri PDF
                      </a>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={deletingId === ds.id}
                        onClick={() => handleDelete(ds)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold disabled:opacity-60"
                        title="Elimina datasheet (solo Admin)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Elimina
                      </button>
                    )}
                  </div>
                </div>

                {ds.testo_estratto ? (
                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 bg-white p-3.5 rounded-xl border border-slate-200 leading-relaxed">
                    {ds.testo_estratto}
                  </pre>
                ) : (
                  <p className="text-xs text-slate-500 italic">
                    Nessun testo estratto disponibile per questo PDF.
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
