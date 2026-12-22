import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Download, Printer, QrCode, ExternalLink } from 'lucide-react';
import { apiGet } from '../api/client';

export default function QRModal({ device, onClose }) {
  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!device) return;
    let active = true;
    setLoading(true);
    setError('');
    apiGet(`/api/devices/${device.id}/qr`)
      .then((data) => {
        if (active) setQrData(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [device]);

  if (!device) return null;

  const imgSrc = qrData?.qr_code_path || device.qr_code_path;
  const targetUrl =
    qrData?.target_url || `${window.location.origin}/diagnosi/${device.id}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="print-only-area bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
        <div className="no-print px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-slate-900">Etichetta QR Dispositivo</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 text-center">
          <div className="inline-block border-2 border-dashed border-slate-300 rounded-2xl p-5 bg-white">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
              TechMate • Diagnosi Rapida
            </p>
            <h4 className="font-extrabold text-lg text-slate-900 mt-1">{device.nome}</h4>
            <p className="text-xs text-slate-600 font-mono">
              {device.marca} • {device.modello} (ID #{device.id})
            </p>

            <div className="my-4 flex items-center justify-center min-h-[220px]">
              {loading ? (
                <div className="text-sm text-slate-500">Generazione QR Code...</div>
              ) : error ? (
                <div className="text-sm text-red-600">{error}</div>
              ) : (
                <img
                  src={imgSrc?.startsWith('data:') ? imgSrc : `${imgSrc}?t=${Date.now()}`}
                  alt={`QR Code per ${device.nome}`}
                  className="w-56 h-56 mx-auto rounded-lg border border-slate-200"
                />
              )}
            </div>

            <p className="text-xs text-slate-500">
              Inquadra il codice con lo smartphone per avviare subito la diagnosi guidata o consultare il manuale d&apos;uso.
            </p>
            <p className="text-[11px] font-mono text-slate-400 mt-1 break-all">
              {targetUrl}
            </p>
          </div>

          <div className="no-print mt-5 grid grid-cols-2 gap-2.5">
            <a
              href={imgSrc}
              download={`techmate-qr-dispositivo-${device.id}.png`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              Scarica PNG
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              <Printer className="w-4 h-4" />
              Stampa Etichetta
            </button>
          </div>

          <Link
            to={`/diagnosi/${device.id}`}
            onClick={onClose}
            className="no-print mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
          >
            Testa link destinazione (/diagnosi/{device.id})
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
