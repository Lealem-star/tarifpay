import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Gauge,
  IdCard,
  Languages,
  LogOut,
  Menu,
  RefreshCw,
  Star,
  User,
  Volume2,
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

type MiniPage = 'join' | 'dashboard' | 'profile' | 'history' | 'coins';

interface PassengerAppProps {
  lang: Lang;
  initialDriverCode: string | null;
  initialOrderId: string | null;
  initialPassenger: PassengerProfile | null;
  onToggleLang: () => void;
  onRequireLogin: (driverCode?: string | null) => void;
  onGoHome: () => void;
}

export function PassengerApp({
  lang,
  initialDriverCode,
  initialOrderId,
  initialPassenger,
  onToggleLang,
  onRequireLogin,
  onGoHome,
}: PassengerAppProps) {
  const [page, setPage] = useState<MiniPage>('join');
  const [menuOpen, setMenuOpen] = useState(false);

  const [passenger, setPassenger] = useState<PassengerProfile | null>(
    initialPassenger,
  );
  const [travels, setTravels] = useState<TravelRecord[]>([]);
  const [lookup, setLookup] = useState<DriverLookupResponse | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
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
    async (driverCode: string) => {
      setLoading(true);
      setRetryDriverCode(null);
      try {
        const clean = driverCode
          .trim()
          .replace(/^(?:TP|LK)-/i, '')
          .replace(/\s+/g, '');
        const res = await apiRequest<DriverLookupResponse>(
          `/passenger/driver/${encodeURIComponent(clean)}`,
        );
        setLookup(res);
        setSelectedSeat(null);
        setPage('dashboard');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Driver not found.';
        setRetryDriverCode(driverCode.trim());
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
    (async () => {
      await ensureAuthenticated();
      if (!active) return;

      if (initialDriverCode) {
        await joinDriver(initialDriverCode);
      }
      if (initialOrderId || getPendingOrder()) {
        await checkPendingOrderOnResume(initialOrderId);
      }
    })();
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

  async function handleNextStop() {
    if (!lookup) return;
    try {
      await apiRequest('/passenger/next-stop', {
        method: 'POST',
        body: JSON.stringify({
          driverCode: lookup.driver.driverCode,
          seatNumber: selectedSeat ?? undefined,
        }),
      });
      showToast('ጫፍ ወራጅ አለ sent to driver!', true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not notify driver.');
    }
  }

  function handleOpenPay() {
    if (!lookup) return;
    if (!lookup.activeTrip) {
      showToast('Driver has not started a trip yet.');
      return;
    }
    if (lookup.driver.paymentMode === 'ADVANCED' && selectedSeat === null) {
      showToast(tr(lang, 'Select your seat below'));
      return;
    }
    setPaySheetOpen(true);
  }

  const subTitle =
    page === 'join' || page === 'dashboard'
      ? tr(lang, 'Join a Taxi')
      : page === 'profile'
        ? tr(lang, 'Passenger Profile')
        : page === 'history'
          ? tr(lang, 'Travel History')
          : tr(lang, 'TarifPay Coin');

  return (
    <div className="min-h-screen bg-slate-200 sm:py-6">
      <div className="relative mx-auto flex min-h-screen max-w-[430px] flex-col overflow-hidden bg-[#F5F8FB] shadow-2xl sm:min-h-[840px] sm:rounded-3xl sm:border sm:border-slate-200">
        {/* Top Bar */}
        <div className="safe-top flex items-center justify-between border-b border-slate-200 bg-white px-4 pb-3">
          <button
            type="button"
            onClick={() => {
              if (page === 'history') setPage('profile');
              else if (page !== 'join') setPage('join');
              else onGoHome();
            }}
            className="flex items-center gap-2 text-base font-bold text-slate-900"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>TarifPay</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (lookup) {
                setLookup(null);
                setPage('join');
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
          <div className="flex items-center gap-2 bg-rose-600 px-4 py-2 text-xs font-bold text-white">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Offline — Check mobile data to join a taxi or pay fare.</span>
          </div>
        )}

        {/* Mini App Sub-Header */}
        <div className="flex items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => {
              if (page !== 'join') setPage('join');
            }}
            className="text-sm font-bold text-slate-900"
          >
            {page !== 'join' ? `◀ ${subTitle}` : subTitle}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!getPassengerToken() && !isRunningInsideSuperApp()) {
                  onRequireLogin(lookup?.driver.driverCode ?? initialDriverCode);
                  return;
                }
                void loadPassengerMe();
                setPage('coins');
              }}
              className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-slate-900"
            >
              <Star className="h-4 w-4 fill-[#FDB82B] text-[#FDB82B]" />
              <span>{passenger?.coinsBalance ?? 0}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              className="flex items-center gap-1 rounded-xl border border-[#FDB82B] bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'EN' : 'አማ'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="rounded-xl border border-[#FDB82B] bg-white p-1.5 text-slate-800"
              aria-label="Menu"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Dropdown Menu */}
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setMenuOpen(false)}
            />
            <div className="absolute top-26 right-4 z-40 w-56 rounded-2xl border border-slate-200 bg-white py-2 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (!getPassengerToken() && !isRunningInsideSuperApp()) {
                    onRequireLogin(lookup?.driver.driverCode ?? initialDriverCode);
                    return;
                  }
                  void loadPassengerMe();
                  setPage('profile');
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <User className="h-4 w-4 text-slate-600" />
                {tr(lang, 'Passenger Profile')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (!getPassengerToken() && !isRunningInsideSuperApp()) {
                    onRequireLogin(lookup?.driver.driverCode ?? initialDriverCode);
                    return;
                  }
                  void loadPassengerMe();
                  setPage('coins');
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Coins className="h-4 w-4 text-[#FDB82B]" />
                {tr(lang, 'TarifPay Coin')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setPage(lookup ? 'dashboard' : 'join');
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Gauge className="h-4 w-4 text-slate-600" />
                {tr(lang, 'Dashboard')}
              </button>
              <hr className="my-1 border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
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
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                {tr(lang, 'Logout')}
              </button>
            </div>
          </>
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
        <main className="safe-bottom flex-1 overflow-y-auto">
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

          {page === 'dashboard' && lookup && (
            <div className="space-y-4 px-4">
              {/* Driver Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-400">
                      {tr(lang, 'Profile')}
                    </div>
                    <div className="text-base font-bold text-slate-900">
                      {lookup.driver.fullName} ({lookup.driver.carModel})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLookup(null);
                      setPage('join');
                    }}
                    className="text-xs font-bold text-rose-600"
                  >
                    [→ {tr(lang, 'Leave Trip')}
                  </button>
                </div>
                <div className="mt-2.5 flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <IdCard className="h-4 w-4 text-slate-400" />
                  <span>
                    {tr(lang, 'Driver ID')} {lookup.driver.driverCode} ·{' '}
                    {lookup.driver.plateNumber}
                  </span>
                </div>
              </div>

              {/* Seat Map */}
              <VehicleSeatSelector
                carModel={lookup.driver.carModel}
                seats={
                  lookup.activeTrip?.seats ??
                  Array.from({ length: lookup.driver.seatCount }, () => false)
                }
                selectedSeat={selectedSeat}
                onSelectSeat={setSelectedSeat}
              />

              {/* Next-Stop Announcement Button */}
              <button
                type="button"
                onClick={handleNextStop}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#E52D27] px-4 py-3 text-left text-white shadow-sm transition hover:bg-[#cf231e]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
                  <Volume2 className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-extrabold">ጫፍ ወራጅ አለ</div>
                  <div className="text-[11px] text-white/85">
                    {tr(lang, 'Plays out loud on the driver’s phone')}
                  </div>
                </div>
              </button>

              {/* Pay Hint Pill + Pay Fare CTA */}
              <div className="flex flex-col items-center gap-2 pt-1">
                <span className="rounded-full bg-[#14733A] px-4 py-1 text-xs font-bold text-white shadow-xs">
                  {tr(lang, 'Tap here to pay')}
                </span>
                <button
                  type="button"
                  onClick={handleOpenPay}
                  className="w-full rounded-2xl bg-[#22B455] py-3.5 text-base font-extrabold text-white shadow-sm transition hover:bg-[#1ca14b]"
                >
                  {tr(lang, 'Pay Fare')}
                </button>
              </div>
            </div>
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
              onOpenCoins={() => setPage('coins')}
              onOpenHistory={() => setPage('history')}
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
        </main>

        {lookup && (
          <PaymentSheet
            open={paySheetOpen}
            lang={lang}
            lookup={lookup}
            selectedSeat={selectedSeat}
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
