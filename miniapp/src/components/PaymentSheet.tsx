import { Lock, X } from 'lucide-react';
import { useState } from 'react';
import { apiRequest, formatEtb, spaceCode, tr } from '../lib/api';
import { startNativeTelebirrPay } from '../lib/telebirrBridge';
import type { DriverLookupResponse, Lang, PreOrderResponse } from '../types';

interface PaymentSheetProps {
  open: boolean;
  lang: Lang;
  lookup: DriverLookupResponse;
  selectedSeat: number | null;
  onClose: () => void;
  onPaid: (coinsEarned: number) => void;
  onError: (msg: string) => void;
}

export function PaymentSheet({
  open,
  lang,
  lookup,
  selectedSeat,
  onClose,
  onPaid,
  onError,
}: PaymentSheetProps) {
  const defaultFare = lookup.activeRoute?.fare ?? 50;
  const stops = lookup.activeRoute?.stops ?? [];
  const isBasic = lookup.driver.paymentMode === 'BASIC';

  const [selectedStopId, setSelectedStopId] = useState<string>('');
  const [customAmount, setCustomAmount] = useState<string>(String(defaultFare));
  const [sandboxOrder, setSandboxOrder] = useState<PreOrderResponse | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const activeStop = stops.find((s) => s.id === selectedStopId);
  const computedAmount = activeStop
    ? activeStop.fare
    : isBasic
      ? Number(customAmount) || 0
      : defaultFare;

  async function handleStartPayment() {
    if (computedAmount <= 0) {
      onError('Enter an amount above 0.');
      return;
    }

    setBusy(true);
    try {
      const preOrder = await apiRequest<PreOrderResponse>('/telebirr/pre-order', {
        method: 'POST',
        body: JSON.stringify({
          driverCode: lookup.driver.driverCode,
          seatNumber: selectedSeat ?? undefined,
          stopId: selectedStopId || undefined,
          amount: isBasic && !selectedStopId ? computedAmount : undefined,
        }),
      });

      const handledNatively = await startNativeTelebirrPay(preOrder.rawRequest);
      if (handledNatively) {
        onPaid(10);
        return;
      }

      // Browser sandbox mode: show simulated Telebirr PIN dialog
      setSandboxOrder(preOrder);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Payment failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSandboxConfirm() {
    if (!sandboxOrder) return;
    if (!/^\d{4,6}$/.test(pin)) {
      onError('Enter a 4–6 digit Telebirr sandbox PIN.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; coinsEarned: number }>(
        '/telebirr/sandbox-confirm',
        {
          method: 'POST',
          body: JSON.stringify({ merchOrderId: sandboxOrder.merchOrderId }),
        },
      );
      setSandboxOrder(null);
      setPin('');
      onPaid(res.coinsEarned || 10);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Payment failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55">
      <div className="w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-white shadow-2xl">
        <div className="bg-gradient-to-br from-[#FDB82B] to-[#F7A30A] px-5 pt-3 pb-5">
          <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-amber-900/20" />
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-lg font-bold text-[#2B1D00]">
                {lookup.driver.fullName}
              </h3>
              <div className="mt-2 inline-block rounded-xl bg-[#0F172A] px-3.5 py-1.5 font-display text-lg font-extrabold tracking-wider text-white">
                {spaceCode(lookup.driver.driverCode)}
              </div>
              {selectedSeat !== null && (
                <div className="mt-2 text-xs font-bold text-[#2B1D00]/80">
                  {tr(lang, 'Seat')}: {selectedSeat}
                </div>
              )}
            </div>
            <button
              onClick={() => {
                setSandboxOrder(null);
                onClose();
              }}
              className="rounded-full p-1 text-[#2B1D00] hover:bg-black/10"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {!sandboxOrder ? (
            <>
              {stops.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-bold tracking-wide text-slate-500 uppercase">
                    Mid-Route Stop (Optional)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedStopId('')}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        selectedStopId === ''
                          ? 'border-[#FDB82B] bg-amber-50 text-amber-900'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Full route ({formatEtb(defaultFare)} ETB)
                    </button>
                    {stops.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedStopId(s.id)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                          selectedStopId === s.id
                            ? 'border-[#FDB82B] bg-amber-50 text-amber-900'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        {s.name} ({formatEtb(s.fare)} ETB)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-1.5 text-xs font-bold tracking-wide text-slate-500 uppercase">
                  {tr(lang, 'AMOUNT')}
                </div>
                <div className="flex items-center gap-2 rounded-2xl border-2 border-[#FDB82B] px-4 py-3">
                  <span className="text-lg font-bold text-slate-400">ETB</span>
                  {isBasic && !selectedStopId ? (
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      className="w-full bg-transparent text-2xl font-extrabold text-slate-900 outline-none"
                    />
                  ) : (
                    <span className="text-2xl font-extrabold text-slate-900">
                      {formatEtb(computedAmount)}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleStartPayment}
                className="w-full rounded-2xl bg-[#22B455] py-3.5 text-base font-extrabold tracking-wide text-white shadow-sm transition hover:bg-[#1ca14b] disabled:opacity-60"
              >
                {busy ? 'Processing...' : lang === 'am' ? 'ልክፈል' : 'TARIFPAY'}
              </button>
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-900">
                <div className="font-bold">Telebirr Sandbox Simulator</div>
                <div className="mt-0.5">
                  Order <span className="font-mono">{sandboxOrder.merchOrderId}</span> ·{' '}
                  {formatEtb(sandboxOrder.amount)} ETB
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600 uppercase">
                  Enter Telebirr PIN (any 4–6 digits in sandbox)
                </label>
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 px-3.5 py-2.5">
                  <Lock className="h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••••"
                    className="w-full bg-transparent text-lg font-bold outline-none"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleSandboxConfirm}
                className="w-full rounded-2xl bg-[#22B455] py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#1ca14b] disabled:opacity-60"
              >
                {busy ? 'Confirming...' : `Confirm ${formatEtb(sandboxOrder.amount)} ETB`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
