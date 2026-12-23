import {
  AlertCircle,
  ArrowLeft,
  Car,
  CheckCircle2,
  Coins,
  IdCard,
  RefreshCw,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PaymentSheet } from '../components/passenger/PaymentSheet';
import { VehicleSeatSelector } from '../components/passenger/VehicleSeatSelector';
import {
  apiRequest,
  getPassengerToken,
  getPendingOrder,
  savePendingOrder,
  setPassengerToken,
  tr,
  verifyPaymentOrder,
} from '../lib/api';
import {
  getTelebirrAuthCode,
  isRunningInsideSuperApp,
  showNativeToast,
} from '../lib/telebirrBridge';
import { JoinTaxiPage } from '../pages/passenger/JoinTaxiPage';
import {
  PassengerProfilePage,
  TarifPayCoinPage,
  TravelHistoryPage,
} from '../pages/passenger/ProfileAndCoinsPages';
import type {
  DriverLookupResponse,
  Lang,
  PassengerMeResponse,
  PassengerProfile,
  TravelRecord,
} from '../types';

type MiniPage =
  | 'connecting'
  | 'join'
  | 'dashboard'
  | 'profile'
  | 'history'
  | 'coins';

interface DriverPrefetchEntry {
  code: string;
  startedAt: number;
  promise: Promise<DriverLookupResponse>;
}

declare global {
  interface Window {
    __TARIFPAY_DRIVER_PREFETCH__?: DriverPrefetchEntry;
  }
}

function consumeDriverPrefetch(
  code: string,
): Promise<DriverLookupResponse> | null {
  if (typeof window === 'undefined') return null;
  const entry = window.__TARIFPAY_DRIVER_PREFETCH__;
  if (!entry) return null;
  window.__TARIFPAY_DRIVER_PREFETCH__ = undefined;
  if (entry.code !== code || Date.now() - entry.startedAt > 15000) {
    return null;
  }
  return entry.promise;
}

interface PassengerAppProps {
  lang: Lang;
  initialDriverCode: string | null;
  initialOrderId: string | null;
  initialPassenger: PassengerProfile | null;
  onChangeLang: (lang: Lang) => void;
  onRequireLogin: (driverCode?: string | null) => void;
  onLeaveTrip: () => void;
  onGoHome: () => void;
}

export function PassengerApp({
  lang,
  initialDriverCode,
  initialOrderId,
  initialPassenger,
  onChangeLang,
  onRequireLogin,
  onLeaveTrip,
  onGoHome,
}: PassengerAppProps) {
  const [page, setPage] = useState<MiniPage>(
    initialDriverCode ? 'connecting' : 'join',
  );

  const [passenger, setPassenger] = useState<PassengerProfile | null>(
    initialPassenger,
  );
  const [travels, setTravels] = useState<TravelRecord[]>([]);
  const [lookup, setLookup] = useState<DriverLookupResponse | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [retryDriverCode, setRetryDriverCode] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  );
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  const showToast = useCallback((text: string, ok = false) => {
    setToast({ text, ok });
    showNativeToast(text, ok);
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadPassengerMe = useCallback(async (): Promise<boolean> => {
    try {
      const me = await apiRequest<PassengerMeResponse>('/passenger/me');
      setPassenger(me.passenger);
      setTravels(me.travels);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/token|auth|not found/i.test(msg)) {
        setPassengerToken(null);
        setPassenger(null);
        return false;
      }
      return true;
    }
  }, []);

  const ensureAuthenticated = useCallback(async () => {
    const existing = getPassengerToken();
    if (existing) {
      await loadPassengerMe();
      return;
    }

    if (isRunningInsideSuperApp()) {
      try {
        const { authCode } = await getTelebirrAuthCode();
        const res = await apiRequest<{
          token: string;
          passenger: PassengerProfile;
        }>('/telebirr/auth', {
          method: 'POST',
          body: JSON.stringify({ authCode }),
        });
        setPassengerToken(res.token);
        setPassenger(res.passenger);
      } catch {
        // Still allow direct driver lookup & AddisPay phone checkout
      }
    }
  }, [loadPassengerMe]);

  const joinDriver = useCallback(
    async (driverCode: string, fromDirectQr = false) => {
      const clean = driverCode
        .trim()
        .replace(/^(?:TP|LK)-/i, '')
        .replace(/\s+/g, '');
      if (!clean) return;

      setLoading(true);
      setRetryDriverCode(null);
      if (fromDirectQr) {
        setPage('connecting');
      }
      try {
        const prefetched = consumeDriverPrefetch(clean);
        const res = prefetched
          ? await prefetched
          : await apiRequest<DriverLookupResponse>(
              `/passenger/driver/${encodeURIComponent(clean)}`,
            );
        setLookup(res);
        setSelectedSeats([]);
        setPage('dashboard');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Driver not found.';
        setRetryDriverCode(clean);
        showToast(msg);
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  const checkPendingOrderOnResume = useCallback(
    async (explicitOrderId?: string | null) => {
      const pending = getPendingOrder();
      const orderId = explicitOrderId || pending?.merchOrderId;
      if (!orderId) return;

      try {
        const check = await verifyPaymentOrder(orderId);
        if (check.status === 'PAID') {
          savePendingOrder(null);
          showToast(
            `Payment verified! +${check.coinsEarned || 10} TarifPay coin`,
            true,
          );
          await loadPassengerMe();
          if (pending?.driverCode) {
            await joinDriver(pending.driverCode);
          }
        } else if (check.status === 'FAILED') {
          savePendingOrder(null);
          showToast('Previous AddisPay payment failed or expired.');
        }
      } catch {
        // Silent retry later if transient network issue
      }
    },
    [joinDriver, loadPassengerMe, showToast],
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;

    // Run auth check and pending order check concurrently so a scanned QR code
    // fetches the driver's live seat map immediately without blocking.
    void ensureAuthenticated();

    if (initialDriverCode) {
      void (async () => {
        if (!active) return;
        await joinDriver(initialDriverCode, true);
      })();
    }

    if (initialOrderId || getPendingOrder()) {
      void checkPendingOrderOnResume(initialOrderId);
    }

    return () => {
      active = false;
    };
  }, [
    ensureAuthenticated,
    initialDriverCode,
    initialOrderId,
    joinDriver,
    checkPendingOrderOnResume,
  ]);

  function handleToggleSeat(seatNumber: number) {
    setSelectedSeats((prev) =>
      prev.includes(seatNumber)
        ? prev.filter((s) => s !== seatNumber)
        : [...prev, seatNumber].sort((a, b) => a - b),
    );
  }

  function handleOpenPay() {
    if (!lookup) return;
    if (!lookup.activeTrip) {
      showToast('Driver has not started a trip yet.');
      return;
    }
    if (lookup.driver.paymentMode === 'ADVANCED' && selectedSeats.length === 0) {
      showToast(tr(lang, 'Select your seat below'));
      return;
    }
    setPaySheetOpen(true);
  }

  function handleOpenProtectedPage(target: 'coins' | 'profile') {
    if (!getPassengerToken() && !isRunningInsideSuperApp()) {
      onRequireLogin(lookup?.driver.driverCode ?? initialDriverCode);
      return;
    }
    void loadPassengerMe();
    setPage(target);
  }

  function handleLogout() {
    setPassengerToken(null);
    savePendingOrder(null);
    setLookup(null);
    setPassenger(null);
    if (isRunningInsideSuperApp()) {
      setPage('join');
      void ensureAuthenticated();
    } else {
      onRequireLogin(null);
    }
  }

  function handleLeaveTrip() {
    setLookup(null);
    setSelectedSeats([]);
    setRetryDriverCode(null);
    setPage('join');
    onLeaveTrip();
  }

  return (
    <div className="h-dvh overflow-hidden bg-slate-200 sm:flex sm:items-center sm:justify-center sm:py-4">
      <div className="relative mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-[#F5F8FB] shadow-2xl sm:h-[min(840px,calc(100dvh-2rem))] sm:rounded-3xl sm:border sm:border-slate-200">
        {/* Top Bar */}
        <div className="safe-top flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 pb-3">
          <button
            type="button"
            onClick={() => {
              if (page === 'history') setPage('profile');
              else if (page === 'coins' || page === 'profile') {
                setPage(lookup ? 'dashboard' : 'join');
              } else if (page !== 'join') {
                handleLeaveTrip();
              } else {
                onGoHome();
              }
            }}
            className="flex items-center gap-2 text-base font-bold text-slate-900"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>TarifPay</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (lookup || page === 'connecting') {
                handleLeaveTrip();
              } else {
                onGoHome();
              }
            }}
            className="rounded-lg p-1 text-slate-700 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Offline Banner */}
        {isOffline && (
          <div className="flex shrink-0 items-center gap-2 bg-rose-600 px-4 py-2 text-xs font-bold text-white">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Offline — Check mobile data to join a taxi or pay fare.</span>
          </div>
        )}

        {/* Toast Alert */}
        {toast && (
          <div className="pointer-events-none absolute top-14 right-3 left-3 z-50">
            <div
              className={`flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-bold shadow-lg ${
                toast.ok
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border border-rose-200 bg-[#111A2E] text-white'
              }`}
            >
              {toast.ok ? (
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4.5 w-4.5 shrink-0 text-rose-400" />
              )}
              <span className="flex-1">{toast.text}</span>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {page === 'dashboard' && lookup ? (
            <>
              {/* Static Driver Info Header */}
              <div className="shrink-0 px-4 pt-3 pb-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-400">
                        {tr(lang, 'Profile')}
                      </div>
                      <div className="truncate text-base font-bold text-slate-900">
                        {lookup.driver.fullName} ({lookup.driver.carModel})
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleLeaveTrip}
                      className="shrink-0 text-xs font-bold text-rose-600"
                    >
                      [→ {tr(lang, 'Leave Trip')}
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <IdCard className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {tr(lang, 'Driver ID')} {lookup.driver.driverCode} ·{' '}
                      {lookup.driver.plateNumber}
                    </span>
                  </div>
                </div>
              </div>

              {/* Scrollable Vehicle Seats Only */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
                <div className="flex min-h-full items-center justify-center py-1">
                  <VehicleSeatSelector
                    carModel={lookup.driver.carModel}
                    seats={
                      lookup.activeTrip?.seats ??
                      Array.from({ length: lookup.driver.seatCount }, () => false)
                    }
                    selectedSeats={selectedSeats}
                    onToggleSeat={handleToggleSeat}
                  />
                </div>
              </div>

              {/* Static Pay Fare Bar docked above Bottom Nav */}
              <div className="shrink-0 space-y-2 border-t border-slate-200/80 bg-white/95 px-4 pt-2.5 pb-2.5 backdrop-blur-xs">
                {selectedSeats.length > 0 && (
                  <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-xs font-bold text-amber-950">
                    <span>
                      {lang === 'am'
                        ? `የተመረጡ መቀመጫዎች (${selectedSeats.length}): ${selectedSeats.join(', ')}`
                        : `Selected Seats (${selectedSeats.length}): ${selectedSeats.join(', ')}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedSeats([])}
                      className="text-rose-600 underline underline-offset-2"
                    >
                      {lang === 'am' ? 'አጽዳ' : 'Clear'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleOpenPay}
                  className="w-full rounded-2xl bg-[#22B455] py-3.5 text-base font-extrabold text-white shadow-sm transition hover:bg-[#1ca14b]"
                >
                  {tr(lang, 'Pay Fare')}
                </button>
              </div>
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto pb-4">
              {page === 'connecting' && (
                loading || !retryDriverCode ? (
                  <div className="flex min-h-full items-center justify-center p-6">
                    <div
                      role="status"
                      aria-label={tr(lang, 'Connecting...')}
                      className="h-14 w-14 animate-spin rounded-full border-[5px] border-amber-200 border-t-[#FDB82B]"
                    />
                  </div>
                ) : (
                  <div className="flex min-h-full items-center justify-center p-4">
                    <div className="w-full rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs">
                      <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
                      <h2 className="mt-3 text-base font-bold text-slate-900">
                        {tr(lang, 'Could not load driver')} {retryDriverCode}
                      </h2>
                      <div className="mt-4 space-y-2.5">
                        <button
                          type="button"
                          onClick={() => void joinDriver(retryDriverCode, true)}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FDB82B] py-3 text-sm font-extrabold text-[#2B1D00] shadow-xs hover:bg-[#f0aa1e]"
                        >
                          <RefreshCw className="h-4 w-4" />
                          {tr(lang, 'Retry Connection')} ({retryDriverCode})
                        </button>
                        <button
                          type="button"
                          onClick={handleLeaveTrip}
                          className="w-full rounded-2xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                          {tr(lang, 'Enter a different Driver ID')}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              )}

              {page === 'join' && (
                <>
                  <JoinTaxiPage
                    lang={lang}
                    onJoinDriver={joinDriver}
                    loading={loading}
                  />
                  {retryDriverCode && !loading && (
                    <div className="px-4">
                      <button
                        type="button"
                        onClick={() => void joinDriver(retryDriverCode)}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-900"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {tr(lang, 'Retry Connection')} ({retryDriverCode})
                      </button>
                    </div>
                  )}
                </>
              )}

              {page === 'profile' && passenger && (
                <PassengerProfilePage
                  lang={lang}
                  passenger={passenger}
                  travels={travels}
                  onUpdateName={async (fullName) => {
                    const res = await apiRequest<{ passenger: PassengerProfile }>(
                      '/passenger/me',
                      {
                        method: 'PATCH',
                        body: JSON.stringify({ fullName }),
                      },
                    );
                    setPassenger(res.passenger);
                    showToast('Profile updated', true);
                  }}
                  onChangeLang={onChangeLang}
                  onOpenCoins={() => setPage('coins')}
                  onOpenHistory={() => setPage('history')}
                  onLogout={handleLogout}
                />
              )}

              {page === 'history' && passenger && (
                <TravelHistoryPage
                  lang={lang}
                  passenger={passenger}
                  travels={travels}
                />
              )}

              {page === 'coins' && passenger && (
                <TarifPayCoinPage
                  lang={lang}
                  passenger={passenger}
                  travels={travels}
                />
              )}
            </div>
          )}
        </main>

        {/* Bottom Navigation Bar */}
        <nav
          aria-label="Passenger navigation"
          className="safe-bottom z-20 grid shrink-0 grid-cols-3 border-t border-slate-200 bg-white/95 px-2 pt-2 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() =>
              setPage(lookup ? 'dashboard' : loading ? 'connecting' : 'join')
            }
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition ${
              page === 'connecting' || page === 'join' || page === 'dashboard'
                ? 'text-[#D99B00]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full transition ${
                page === 'connecting' || page === 'join' || page === 'dashboard'
                  ? 'bg-amber-100 text-[#B45309]'
                  : ''
              }`}
            >
              <Car className="h-5 w-5" />
            </span>
            <span>{lang === 'am' ? 'ጉዞ' : 'Ride'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenProtectedPage('coins')}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition ${
              page === 'coins'
                ? 'text-[#D99B00]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full transition ${
                page === 'coins' ? 'bg-amber-100 text-[#B45309]' : ''
              }`}
            >
              <Coins className="h-5 w-5" />
            </span>
            <span>{lang === 'am' ? 'ኮይን' : 'Coins'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenProtectedPage('profile')}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition ${
              page === 'profile' || page === 'history'
                ? 'text-[#D99B00]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full transition ${
                page === 'profile' || page === 'history'
                  ? 'bg-amber-100 text-[#B45309]'
                  : ''
              }`}
            >
              <User className="h-5 w-5" />
            </span>
            <span>{lang === 'am' ? 'መገለጫ' : 'Profile'}</span>
          </button>
        </nav>

        {lookup && (
          <PaymentSheet
            open={paySheetOpen}
            lang={lang}
            lookup={lookup}
            selectedSeats={selectedSeats}
            initialFullName={passenger?.fullName ?? null}
            initialPhone={passenger?.phone ?? null}
            onClose={() => setPaySheetOpen(false)}
            onError={(msg) => showToast(msg)}
            onPaid={async (coinsEarned) => {
              setPaySheetOpen(false);
              showToast(`Payment successful! +${coinsEarned} TarifPay coin`, true);
              await Promise.all([
                joinDriver(lookup.driver.driverCode),
                loadPassengerMe(),
              ]);
            }}
          />
        )}
      </div>
    </div>
  );
}
