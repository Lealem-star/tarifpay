import { CheckCircle2, Lock, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  apiRequest,
  formatEtb,
  pollPaymentOrderUntilSettled,
  savePendingOrder,
  spaceCode,
  tr,
  verifyPaymentOrder,
} from '../lib/api';
import {
  hideNativeLoading,
  isRunningInsideSuperApp,
  showNativeLoading,
  startNativeTelebirrPay,
} from '../lib/telebirrBridge';
import type {
  DriverLookupResponse,
  Lang,
  OrderVerificationResponse,
  PreOrderResponse,
} from '../types';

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
  const [activeOrder, setActiveOrder] = useState<PreOrderResponse | null>(null);
  const [phase, setPhase] = useState<
    'form' | 'sandbox_pin' | 'verifying' | 'live_browser_notice'
  >('form');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifyingText, setVerifyingText] = useState('');

  // Prevents accidental double-submit or duplicate pre-order calls
  const inFlightRef = useRef(false);

  // Reset sheet state whenever closed or driver changes
  useEffect(() => {
    if (!open) {
      setActiveOrder(null);
      setPhase('form');
      setPin('');
      setBusy(false);
      setVerifyingText('');
      inFlightRef.current = false;
    }
  }, [open]);

  // Reconcile pending order automatically when user returns from Telebirr app/overlay
  useEffect(() => {
    if (!open || phase !== 'verifying' || !activeOrder) return;

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        void reconcileOrder(activeOrder.merchOrderId, false);
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, phase, activeOrder]);

  if (!open) return null;

  const activeStop = stops.find((s) => s.id === selectedStopId);
  const computedAmount = activeStop
    ? activeStop.fare
    : isBasic
      ? Number(customAmount) || 0
      : defaultFare;

  async function reconcileOrder(merchOrderId: string, poll = true) {
    setBusy(true);
    setVerifyingText(tr(lang, 'Verifying payment...'));
    try {
      const check: OrderVerificationResponse = poll
        ? await pollPaymentOrderUntilSettled(merchOrderId)
        : await verifyPaymentOrder(merchOrderId);

      if (check.status === 'PAID') {
        savePendingOrder(null);
        setActiveOrder(null);
        setPhase('form');
        onPaid(check.coinsEarned || 10);
        return;
      }

      if (check.status === 'FAILED') {
        savePendingOrder(null);
        setActiveOrder(null);
        setPhase('form');
        onError('Telebirr reported that the payment failed or expired.');
        return;
      }

      // Still PENDING waiting for Telebirr server webhook `/telebirr/notify`
      setVerifyingText(
        'Payment is still awaiting Telebirr confirmation. Tap Check Status again once Telebirr completes.',
      );
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to verify payment with backend.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleStartPayment() {
    if (inFlightRef.current || busy) return;
    if (computedAmount <= 0) {
      onError('Enter an amount above 0.');
      return;
    }

    inFlightRef.current = true;
    setBusy(true);
    showNativeLoading(tr(lang, 'Processing...'));

    try {
      // Reuse existing pending order for the exact same selection to prevent double charge
      const order =
        activeOrder &&
        activeOrder.amount === computedAmount &&
        activeOrder.seatNumber === (selectedSeat ?? null)
          ? activeOrder
          : await apiRequest<PreOrderResponse>('/telebirr/pre-order', {
              method: 'POST',
              body: JSON.stringify({
                driverCode: lookup.driver.driverCode,
                seatNumber: selectedSeat ?? undefined,
                stopId: selectedStopId || undefined,
                amount: isBasic && !selectedStopId ? computedAmount : undefined,
              }),
            });

      setActiveOrder(order);
      savePendingOrder({
        merchOrderId: order.merchOrderId,
        driverCode: lookup.driver.driverCode,
        amount: order.amount,
        seatNumber: order.seatNumber,
        createdAt: Date.now(),
      });

      const outcome = await startNativeTelebirrPay(order.rawRequest);
      hideNativeLoading();

      if (outcome.status === 'cancelled') {
        onError(outcome.message);
        return;
      }

      if (outcome.status === 'failed') {
        onError(outcome.message);
        return;
      }

      if (outcome.status === 'verify_required') {
        // Never trust native callback alone: verify settlement on backend
        setPhase('verifying');
        await reconcileOrder(order.merchOrderId, true);
        return;
      }

      // Browser fallback behavior depends strictly on backend mode:
      // Never simulate a successful payment when backend is in live Telebirr mode.
      if (order.mode === 'live') {
        setPhase('live_browser_notice');
        return;
      }

      setPhase('sandbox_pin');
    } catch (err) {
      hideNativeLoading();
      onError(
        err instanceof Error ? err.message : 'Payment failed. Please try again.',
      );
    } finally {
      setBusy(false);
      inFlightRef.current = false;
    }
  }

  async function handleSandboxConfirm() {
    if (inFlightRef.current || busy || !activeOrder) return;
    if (activeOrder.mode !== 'sandbox_mock') {
      onError('Sandbox confirmation is disabled in live Telebirr mode.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      onError('Enter a 4–6 digit Telebirr sandbox PIN.');
      return;
    }

    inFlightRef.current = true;
    setBusy(true);
    try {
      await apiRequest<{ ok: boolean; coinsEarned: number }>(
        '/telebirr/sandbox-confirm',
        {
          method: 'POST',
          body: JSON.stringify({ merchOrderId: activeOrder.merchOrderId }),
        },
      );
      // Verify canonical state via backend order endpoint
      await reconcileOrder(activeOrder.merchOrderId, false);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'Payment failed. Please try again.',
      );
    } finally {
      setBusy(false);
      inFlightRef.current = false;
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55">
      <div className="safe-bottom w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-white shadow-2xl">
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
              type="button"
              onClick={() => {
                setActiveOrder(null);
                setPhase('form');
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
          {phase === 'form' && (
            <>
              {stops.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-bold tracking-wide text-slate-500 uppercase">
                    {tr(lang, 'Mid-Route Stop (Optional)')}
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
                      {tr(lang, 'Full route')} ({formatEtb(defaultFare)} ETB)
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
                {busy
                  ? tr(lang, 'Processing...')
                  : lang === 'am'
                    ? 'ልክፈል'
                    : 'PAY WITH TELEBIRR'}
              </button>
            </>
          )}

          {phase === 'sandbox_pin' && activeOrder && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-900">
                <div className="font-bold">Telebirr Sandbox Simulator (Test Mode)</div>
                <div className="mt-0.5">
                  Order <span className="font-mono">{activeOrder.merchOrderId}</span>{' '}
                  · {formatEtb(activeOrder.amount)} ETB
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
                {busy
                  ? tr(lang, 'Verifying payment...')
                  : `Confirm ${formatEtb(activeOrder.amount)} ETB`}
              </button>
            </div>
          )}

          {phase === 'verifying' && activeOrder && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <div className="font-bold">Backend Payment Verification</div>
                  <p className="mt-1 leading-relaxed text-amber-900">
                    {verifyingText ||
                      'Checking official settlement status with TarifPay server...'}
                  </p>
                  <div className="mt-1.5 font-mono text-[11px] text-amber-700">
                    Order: {activeOrder.merchOrderId}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => reconcileOrder(activeOrder.merchOrderId, false)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] py-3.5 text-sm font-extrabold text-white disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
                {busy ? 'Checking...' : 'Check Payment Status'}
              </button>
            </div>
          )}

          {phase === 'live_browser_notice' && activeOrder && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-950">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <div className="font-bold">
                    {isRunningInsideSuperApp()
                      ? 'Telebirr SuperApp Payment SDK Required'
                      : 'Open Inside Telebirr SuperApp to Pay'}
                  </div>
                  <p className="mt-1 leading-relaxed text-rose-900">
                    Live order{' '}
                    <span className="font-mono">{activeOrder.merchOrderId}</span> (
                    {formatEtb(activeOrder.amount)} ETB) was created on the backend.
                    Real Telebirr payments can only be authorized inside the
                    Telebirr SuperApp container and cannot be simulated in a web
                    browser.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => reconcileOrder(activeOrder.merchOrderId, false)}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                Verify Payment Status
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
