import {
  AlertCircle,
  ArrowLeft,
  Car,
  IdCard,
  RefreshCw,
  Ticket,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from '../components/ToastProvider';
import { PaymentSheet } from '../components/passenger/PaymentSheet';
import { VehicleSeatSelector } from '../components/passenger/VehicleSeatSelector';
import {
  getPassengerToken,
  getPendingOrder,
  savePendingOrder,
  tr,
  verifyPaymentOrder,
} from '../lib/api';
import { JoinTaxiPage } from '../pages/passenger/JoinTaxiPage';
import {
  PassengerEntriesPage,
  PassengerProfilePage,
  TravelHistoryPage,
} from '../pages/passenger/ProfileAndCoinsPages';
import {
  tarifpayApi,
  useLazyGetPassengerMeQuery,
  useLazyLookupDriverQuery,
  useUpdatePassengerMeMutation,
} from '../store/api/tarifpayApi';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logoutPassenger, setPassenger } from '../store/slices/authSlice';
import {
  clearRideSeats,
  resetRide,
  setPaySheetOpen,
  setRideLookup,
  toggleRideSeat,
} from '../store/slices/rideSlice';
import type {
  DriverLookupResponse,
  Lang,
  PassengerProfile,
  TravelRecord,
} from '../types';

type MiniPage =
  | 'connecting'
  | 'join'
  | 'dashboard'
  | 'profile'
  | 'history'
  | 'entries';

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
  const dispatch = useAppDispatch();
  const storePassenger = useAppSelector((s) => s.auth.passenger);
  const lookup = useAppSelector((s) => s.ride.lookup);
  const selectedSeats = useAppSelector((s) => s.ride.selectedSeats);
  const paySheetOpen = useAppSelector((s) => s.ride.paySheetOpen);

  const passenger = storePassenger ?? initialPassenger;

  const [page, setPage] = useState<MiniPage>(
    initialDriverCode ? 'connecting' : 'join',
  );

  const [travels, setTravels] = useState<TravelRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [retryDriverCode, setRetryDriverCode] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  );

  const [fetchPassengerMe] = useLazyGetPassengerMeQuery();
  const [fetchDriverLookup] = useLazyLookupDriverQuery();
  const [updatePassengerNameMut] = useUpdatePassengerMeMutation();

  const showToast = useCallback((text: string, ok = false) => {
    if (ok) {
      toast.success(text);
    } else {
      toast.error(text);
    }
  }, []);

  const loadPassengerMe = useCallback(async (): Promise<boolean> => {
    try {
      const me = await fetchPassengerMe().unwrap();
      dispatch(setPassenger(me.passenger));
      setTravels(me.travels);
      return true;
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : err instanceof Error
            ? err.message
            : '';
      if (/token|auth|not found/i.test(msg)) {
        dispatch(logoutPassenger());
        return false;
      }
      return true;
    }
  }, [dispatch, fetchPassengerMe]);

  const ensureAuthenticated = useCallback(async () => {
    const existing = getPassengerToken();
    if (existing) {
      await loadPassengerMe();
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
          : await fetchDriverLookup(clean, false).unwrap();
        dispatch(setRideLookup(res));
        setPage('dashboard');
      } catch (err) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : err instanceof Error
              ? err.message
              : 'Driver not found.';
        setRetryDriverCode(clean);
        showToast(msg);
      } finally {
        setLoading(false);
      }
    },
    [dispatch, fetchDriverLookup, showToast],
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
          const issued = check.campaignEntries ?? [];
          const msg =
            issued.length > 0
              ? `Payment verified! Lottery ${issued.length > 1 ? 'entries' : 'entry'}: ${issued.map((e) => e.publicEntryNumber).join(', ')}`
              : 'Payment verified!';
          showToast(msg, true);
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
    dispatch(toggleRideSeat(seatNumber));
  }

  function handleOpenPay() {
    if (!lookup) return;
    if (!lookup.activeTrip) {
      toast.warning('Driver has not started a trip yet.');
      return;
    }
    if (lookup.driver.paymentMode === 'ADVANCED' && selectedSeats.length === 0) {
      toast.info(tr(lang, 'Select your seat below'));
      return;
    }
    dispatch(setPaySheetOpen(true));
  }

  function handleOpenProtectedPage(target: 'entries' | 'profile') {
    if (!getPassengerToken()) {
      onRequireLogin(lookup?.driver.driverCode ?? initialDriverCode);
      return;
    }
    void loadPassengerMe();
    setPage(target);
  }

  function handleLogout() {
    savePendingOrder(null);
    dispatch(resetRide());
    dispatch(logoutPassenger());
    dispatch(tarifpayApi.util.invalidateTags(['PassengerMe', 'PassengerEntries']));
    onRequireLogin(null);
  }

  function handleLeaveTrip() {
    dispatch(resetRide());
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
              else if (page === 'entries' || page === 'profile') {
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
                      onClick={() => dispatch(clearRideSeats())}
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
                    const res = await updatePassengerNameMut({ fullName }).unwrap();
                    dispatch(setPassenger(res.passenger));
                    showToast('Profile updated', true);
                  }}
                  onChangeLang={onChangeLang}
                  onOpenEntries={() => setPage('entries')}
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

              {page === 'entries' && passenger && (
                <PassengerEntriesPage lang={lang} />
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
            onClick={() => handleOpenProtectedPage('entries')}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition ${
              page === 'entries'
                ? 'text-[#D99B00]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full transition ${
                page === 'entries' ? 'bg-amber-100 text-[#B45309]' : ''
              }`}
            >
              <Ticket className="h-5 w-5" />
            </span>
            <span>{lang === 'am' ? 'ዕጣዎቼ' : 'My Entries'}</span>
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
            onClose={() => dispatch(setPaySheetOpen(false))}
            onError={(msg) => showToast(msg)}
            onPaid={async (campaignEntries) => {
              dispatch(setPaySheetOpen(false));
              const msg =
                campaignEntries.length > 0
                  ? `Payment successful! Lottery ${campaignEntries.length > 1 ? 'entries' : 'entry'}: ${campaignEntries.map((e) => e.publicEntryNumber).join(', ')}`
                  : 'Payment successful!';
              showToast(msg, true);
              dispatch(tarifpayApi.util.invalidateTags(['PassengerEntries', 'PassengerMe']));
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
