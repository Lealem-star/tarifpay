import { QrCode, Search } from 'lucide-react';
import { FormEvent, Suspense, lazy, useState } from 'react';
import { LOGO_SRC, tr } from '../../lib/api';
import { scanDriverQr } from '../../lib/telebirrBridge';
import type { Lang } from '../../types';

const QrScannerModal = lazy(() =>
  import('../../components/passenger/QrScannerModal').then((m) => ({
    default: m.QrScannerModal,
  })),
);

interface JoinTaxiPageProps {
  lang: Lang;
  onJoinDriver: (driverCode: string) => Promise<void>;
  loading: boolean;
}

export function JoinTaxiPage({
  lang,
  onJoinDriver,
  loading,
}: JoinTaxiPageProps) {
  const [code, setCode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    await onJoinDriver(code.trim());
  }

  async function handleScan() {
    const res = await scanDriverQr();
    if (res.code) {
      setCode(res.code);
      await onJoinDriver(res.code);
      return;
    }
    if (!res.supported) {
      setScannerOpen(true);
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <img
            src={LOGO_SRC}
            alt="TarifPay"
            className="h-12 w-auto object-contain"
          />
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {tr(lang, 'Ride with TarifPay')}
            </h2>
            <p className="text-xs text-slate-500">
              {tr(
                lang,
                'Enter the driver ID on the sticker or scan their QR code',
              )}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 focus-within:border-[#FDB82B] focus-within:bg-white">
            <Search className="h-4.5 w-4.5 text-slate-400" />
            <input
              type="text"
              inputMode="text"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={tr(lang, 'Driver ID (e.g. 380058 or TP-380058)')}
              className="w-full bg-transparent text-base font-bold text-slate-900 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-[#FDB82B] py-3.5 text-sm font-extrabold text-[#2B1D00] shadow-xs transition hover:bg-[#f0aa1e] disabled:opacity-60"
          >
            {loading ? tr(lang, 'Connecting...') : tr(lang, 'Join Taxi')}
          </button>
        </form>

        <button
          type="button"
          onClick={handleScan}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <QrCode className="h-4.5 w-4.5 text-[#1D8FD1]" />
          {tr(lang, 'Scan QR Sticker')}
        </button>
      </div>

      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            open={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onDetected={(detectedCode) => {
              setScannerOpen(false);
              setCode(detectedCode);
              void onJoinDriver(detectedCode);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
