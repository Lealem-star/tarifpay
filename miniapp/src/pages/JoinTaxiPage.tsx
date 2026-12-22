import { QrCode, Search, Server } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  DEFAULT_LOCAL_API,
  DEFAULT_RENDER_API,
  getApiBaseUrl,
  isApiSwitcherAllowed,
  setApiBaseUrl,
  tr,
} from '../lib/api';
import { scanDriverQr } from '../lib/telebirrBridge';
import type { Lang } from '../types';

interface JoinTaxiPageProps {
  lang: Lang;
  onJoinDriver: (driverCode: string) => Promise<void>;
  onNotice: (msg: string) => void;
  loading: boolean;
}

export function JoinTaxiPage({
  lang,
  onJoinDriver,
  onNotice,
  loading,
}: JoinTaxiPageProps) {
  const [code, setCode] = useState('380058');
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl);
  const [showApiBox, setShowApiBox] = useState(false);
  const canSwitchApi = isApiSwitcherAllowed();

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
      onNotice(
        'QR scanning requires the Telebirr SuperApp container. Enter the Driver ID above.',
      );
    } else {
      onNotice('No QR code scanned.');
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <img
            src="./tarifpay_logo.png"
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
              placeholder={tr(lang, 'Driver ID (e.g. 380058 or LK-380058)')}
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
          {tr(lang, 'Scan Telebirr QR Sticker')}
        </button>
      </div>

      {canSwitchApi && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
          <button
            type="button"
            onClick={() => setShowApiBox((v) => !v)}
            className="flex w-full items-center justify-between font-semibold text-slate-600"
          >
            <span className="flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5" />
              API: {apiUrl.replace(/^https?:\/\//, '')}
            </span>
            <span>{showApiBox ? 'Hide' : 'Switch'}</span>
          </button>
          {showApiBox && (
            <div className="mt-3 space-y-2">
              <input
                type="url"
                value={apiUrl}
                onChange={(e) => {
                  setApiUrl(e.target.value);
                  setApiBaseUrl(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setApiUrl(DEFAULT_RENDER_API);
                    setApiBaseUrl(DEFAULT_RENDER_API);
                  }}
                  className="flex-1 rounded-lg border border-slate-200 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Render Live
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setApiUrl(DEFAULT_LOCAL_API);
                    setApiBaseUrl(DEFAULT_LOCAL_API);
                  }}
                  className="flex-1 rounded-lg border border-slate-200 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Local :4000
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
