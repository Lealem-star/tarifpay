import {
  CheckCircle2,
  ExternalLink,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  apiRequest,
  formatEtb,
  pollPaymentOrderUntilSettled,
  savePendingOrder,
  setPassengerToken,
  spaceCode,
  tr,
  verifyPaymentOrder,
} from '../../lib/api';
import type {
  DriverLookupResponse,
  Lang,
  OrderVerificationResponse,
  PreOrderResponse,
} from '../../types';

interface PaymentSheetProps {
  open: boolean;
  lang: Lang;
  lookup: DriverLookupResponse;
  selectedSeats: number[];
  initialFullName?: string | null;
  initialPhone?: string | null;
  onClose: () => void;
  onPaid: (
    campaignEntries: Array<{
      publicEntryNumber: string;
      status: string;
      seatNumber: number | null;
    }>,
  ) => void;
  onError: (msg: string) => void;
}

export function PaymentSheet({
  open,
  lang,
  lookup,
  selectedSeats,
  initialFullName,
  initialPhone,
  onClose,
  onPaid,
  onError,
}: PaymentSheetProps) {
  const defaultFare = lookup.activeRoute?.fare ?? 50;
  const stops = lookup.activeRoute?.stops ?? [];
  const isBasic = lookup.driver.paymentMode === 'BASIC';

  const [selectedStopId, setSelectedStopId] = useState<string>('');
  const [customAmount, setCustomAmount] = useState<string>(String(defaultFare));
  const [fullName, setFullName] = useState<string>(initialFullName ?? '');
  const [phone, setPhone] = useState<string>(initialPhone ?? '');
  const [activeOrder, setActiveOrder] = useState<PreOrderResponse | null>(null);
  const [phase, setPhase] = useState<
    'form' | 'sandbox_confirm' | 'live_checkout' | 'verifying'
  >('form');
  const [busy, setBusy] = useState(false);
  const [verifyingText, setVerifyingText] = useState('');

  const inFlightRef = useRef(false);

  useEffect(() => {
    if (initialFullName && !fullName) {
      setFullName(initialFullName);
    }
  }, [initialFullName, fullName]);

  useEffect(() => {
    if (initialPhone && !phone) {
      setPhone(initialPhone);
    }
  }, [initialPhone, phone]);

  useEffect(() => {
    if (!open) {
      setActiveOrder(null);
      setPhase('form');
      setBusy(false);
      setVerifyingText('');
      inFlightRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (
      !open ||
      (phase !== 'verifying' && phase !== 'live_checkout') ||
      !activeOrder
    ) {
      return;
    }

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
  const seatCountMultiplier = Math.max(1, selectedSeats.length);
  const unitAmount = activeStop
    ? activeStop.fare
    : isBasic
      ? Number(customAmount) || 0
      : defaultFare;
  const computedAmount = Number((unitAmount * seatCountMultiplier).toFixed(2));
  const commissionPercent = Math.max(0, lookup.commissionPercent ?? 0);
  const commissionFee =
    commissionPercent > 0 && computedAmount > 0
      ? Math.round((computedAmount * 100 * Math.round(commissionPercent * 100)) / 10000) /
        100
      : 0;
  const totalPayable = Number((computedAmount + commissionFee).toFixed(2));

  const cleanPhone = phone.replace(/\D/g, '').replace(/^(251|0)/, '');
  const isPhoneValid = /^[97]\d{8}$/.test(cleanPhone);
  const isNameValid = fullName.trim().length >= 2;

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
        onPaid(check.campaignEntries ?? []);
        return;
      }

      if (check.status === 'FAILED') {
        savePendingOrder(null);
        setActiveOrder(null);
        setPhase('form');
        onError('AddisPay reported that the payment failed or expired.');
        return;
      }

      setVerifyingText(
        'Payment is still awaiting AddisPay confirmation. Tap Check Status again once AddisPay completes.',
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
    if (!isNameValid) {
      onError(
        lang === 'am'
          ? 'ሙሉ ስምዎን ያስገቡ።'
          : 'Enter your full name to register and pay.',
      );
      return;
    }
    if (!isPhoneValid) {
      onError(
        lang === 'am'
          ? 'ትክክለኛ ስልክ ቁጥር ያስገቡ (09xxxxxxxx ወይም 07xxxxxxxx)።'
          : 'Enter your phone number (09xxxxxxxx or 07xxxxxxxx) to pay with AddisPay.',
      );
      return;
    }

    inFlightRef.current = true;
    setBusy(true);

    try {
      const returnUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}#/app?driver=${encodeURIComponent(lookup.driver.driverCode)}`
          : undefined;

      const order =
        activeOrder &&
        activeOrder.amount === totalPayable &&
        JSON.stringify(activeOrder.seatNumbers ?? []) ===
          JSON.stringify(selectedSeats)
          ? activeOrder
          : await apiRequest<PreOrderResponse>('/addispay/pre-order', {
              method: 'POST',
              body: JSON.stringify({
                driverCode: lookup.driver.driverCode,
                seatNumber: selectedSeats[0] ?? undefined,
                seatNumbers:
                  selectedSeats.length > 0 ? selectedSeats : undefined,
                stopId: selectedStopId || undefined,
                amount: isBasic && !selectedStopId ? computedAmount : undefined,
                fullName: fullName.trim(),
                phone: cleanPhone,
                redirectUrl: returnUrl,
              }),
            });

      if (order.token) {
        setPassengerToken(order.token);
      }

      setActiveOrder(order);
      savePendingOrder({
        merchOrderId: order.merchOrderId,
        driverCode: lookup.driver.driverCode,
        amount: order.amount,
        seatNumber: order.seatNumber,
        createdAt: Date.now(),
      });

      if (order.mode === 'live' && order.checkoutUrl) {
        setPhase('live_checkout');
        window.location.assign(order.checkoutUrl);
        return;
      }

      setPhase('sandbox_confirm');
    } catch (err) {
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
      onError('Sandbox confirmation is disabled in live AddisPay mode.');
      return;
    }

    inFlightRef.current = true;
    setBusy(true);
    try {
      await apiRequest<{ ok: boolean; coinsEarned: number }>(
        '/addispay/sandbox-confirm',
        {
          method: 'POST',
          body: JSON.stringify({ merchOrderId: activeOrder.merchOrderId }),
        },
      );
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
              {selectedSeats.length > 0 && (
                <div className="mt-2 text-xs font-bold text-[#2B1D00]/80">
                  {selectedSeats.length > 1
                    ? `${lang === 'am' ? 'መቀመጫዎች' : 'Seats'}: ${selectedSeats.join(', ')}`
                    : `${tr(lang, 'Seat')}: ${selectedSeats[0]}`}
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
                      {formatEtb(totalPayable)}
                    </span>
                  )}
                </div>
                {selectedSeats.length > 1 && (
                  <div className="mt-1.5 text-xs font-semibold text-amber-800">
                    {seatCountMultiplier} {lang === 'am' ? 'መቀመጫዎች' : 'seats'} ×{' '}
                    {formatEtb(unitAmount)} ETB = {formatEtb(computedAmount)} ETB
                  </div>
                )}
                {commissionFee > 0 && (
                  <div className="mt-1 text-xs font-medium text-slate-600">
                    {lang === 'am'
                      ? `ታሪፍ ${formatEtb(computedAmount)} ETB + የአገልግሎት ክፍያ (${commissionPercent}%): ${formatEtb(commissionFee)} ETB · ጠቅላላ ${formatEtb(totalPayable)} ETB`
                      : `Fare ${formatEtb(computedAmount)} ETB + TarifPay fee (${commissionPercent}%): ${formatEtb(commissionFee)} ETB · Total ${formatEtb(totalPayable)} ETB`}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold tracking-wide text-slate-500 uppercase">
                  {lang === 'am' ? 'ሙሉ ስም' : 'FULL NAME'}
                </label>
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 focus-within:border-[#FDB82B] focus-within:bg-white">
                  <User className="h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={lang === 'am' ? 'ሙሉ ስምዎን ያስገቡ' : 'Enter your full name'}
                    className="w-full bg-transparent text-base font-bold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold tracking-wide text-slate-500 uppercase">
                  {lang === 'am' ? 'ስልክ ቁጥር' : 'YOUR PHONE NUMBER'}
                </label>
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 focus-within:border-[#FDB82B] focus-within:bg-white">
                  <Phone className="h-4 w-4 text-slate-400" />
                  <span className="text-sm font-bold text-slate-700">+251</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09xxxxxxxx"
                    className="w-full bg-transparent text-base font-bold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                  />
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
                    ? 'በAddisPay ክፈል'
                    : 'PAY WITH ADDISPAY'}
              </button>
            </>
          )}

          {phase === 'sandbox_confirm' && activeOrder && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                <div className="flex items-center gap-2 font-bold">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>AddisPay Checkout (Sandbox Mode)</span>
                </div>
                <div className="mt-1.5 space-y-0.5 text-emerald-900">
                  <div>
                    Order:{' '}
                    <span className="font-mono font-semibold">
                      {activeOrder.merchOrderId}
                    </span>
                  </div>
                  <div>Phone: +251{cleanPhone}</div>
                  <div className="font-bold">
                    Total: {formatEtb(activeOrder.amount)} ETB
                  </div>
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
                  : `Proceed & Pay ${formatEtb(activeOrder.amount)} ETB`}
              </button>
            </div>
          )}

          {phase === 'live_checkout' && activeOrder && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <div className="font-bold">AddisPay Checkout Ready</div>
                  <p className="mt-1 leading-relaxed text-amber-900">
                    {verifyingText ||
                      `Complete your ${formatEtb(activeOrder.amount)} ETB payment on AddisPay, then tap Verify Payment Status.`}
                  </p>
                  <div className="mt-1.5 font-mono text-[11px] text-amber-700">
                    Ref: {activeOrder.merchOrderId}
                  </div>
                </div>
              </div>

              {activeOrder.checkoutUrl && (
                <a
                  href={activeOrder.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#22B455] py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#1ca14b]"
                >
                  <span>Open AddisPay Checkout</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => reconcileOrder(activeOrder.merchOrderId, false)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] py-3.5 text-sm font-extrabold text-white disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
                {busy ? 'Checking...' : 'Verify Payment Status'}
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
                      'Checking official settlement status with AddisPay...'}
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
        </div>
      </div>
    </div>
  );
}
