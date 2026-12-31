import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Calendar,
  Car,
  CheckCircle2,
  MapPin,
  Phone,
  Route,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { formatAddisDate, formatEtb } from '../../lib/api';
import {
  formatEthiopianShortYmd,
  getAddisDateYmd,
} from '../../lib/ethiopianCalendar';
import {
  useFinishAdminTripMutation,
  useGetAdminDriverDetailQuery,
  usePatchAdminDriverMutation,
  usePatchAdminDriverStatusMutation,
} from '../../store/api/tarifpayApi';
import type {
  DriverDetailResponse,
  DriverPerformanceRange,
  Lang,
} from '../../types';
import { toast } from '../ToastProvider';
import { DriverHistorySection } from './DriverHistorySection';
import { EthiopianDatePicker } from './EthiopianDatePicker';
import { RouteHistorySection } from './RouteHistorySection';

type DetailTab = 'overview' | 'routes' | 'transactions' | 'profile' | 'history';

interface DriverPerformanceViewProps {
  driverId: string;
  onBack: () => void;
  onUpdated: () => void;
  canVerifyDrivers?: boolean;
  lang?: Lang;
}

export function DriverPerformanceView({
  driverId,
  onBack,
  onUpdated,
  canVerifyDrivers = true,
  lang = 'en',
}: DriverPerformanceViewProps) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [range, setRange] = useState<DriverPerformanceRange>('daily');
  const [customFrom, setCustomFrom] = useState(() =>
    getAddisDateYmd(Date.now() - 13 * 24 * 60 * 60 * 1000),
  );
  const [customTo, setCustomTo] = useState(() => getAddisDateYmd());

  const [busy, setBusy] = useState(false);

  const {
    data: detail,
    isFetching: loading,
    error: queryError,
  } = useGetAdminDriverDetailQuery({
    driverId,
    range,
    from: customFrom,
    to: customTo,
  });

  const [patchDriver] = usePatchAdminDriverMutation();
  const [patchDriverStatus] = usePatchAdminDriverStatusMutation();
  const [finishTripMut] = useFinishAdminTripMutation();

  const error =
    queryError && 'message' in queryError
      ? queryError.message
      : queryError
        ? 'Failed to load driver details'
        : null;

  async function toggleVerified() {
    if (!detail) return;
    setBusy(true);
    try {
      const res = await patchDriver({
        driverId: detail.driver.id,
        body: { isVerified: !detail.driver.isVerified },
      }).unwrap();
      toast.success(
        res.driver.isVerified
          ? `${res.driver.fullName} marked as verified.`
          : `${res.driver.fullName} marked as unverified.`,
      );
      onUpdated();
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Update failed',
      );
    } finally {
      setBusy(false);
    }
  }

  async function switchPaymentMode() {
    if (!detail) return;
    const next = detail.driver.paymentMode === 'ADVANCED' ? 'BASIC' : 'ADVANCED';
    setBusy(true);
    try {
      await patchDriver({
        driverId: detail.driver.id,
        body: { paymentMode: next },
      }).unwrap();
      toast.success(`Payment mode switched to ${next}.`);
      onUpdated();
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Update failed',
      );
    } finally {
      setBusy(false);
    }
  }

  async function finishTrip(tripId: string) {
    if (!detail) return;
    setBusy(true);
    try {
      await finishTripMut({ tripId, driverId: detail.driver.id }).unwrap();
      toast.success('Trip marked as finished.');
      onUpdated();
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not finish trip',
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleDriverSuspension() {
    if (!detail) return;
    const nextSuspended = !detail.driver.isSuspended;
    const reason = nextSuspended
      ? window.prompt(
          `Reason for suspending ${detail.driver.fullName} (optional):`,
          detail.driver.suspendedReason ?? '',
        )
      : '';
    if (nextSuspended && reason === null) {
      return;
    }
    if (
      !nextSuspended &&
      !window.confirm(`Reactivate driver ${detail.driver.fullName}?`)
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await patchDriverStatus({
        driverId: detail.driver.id,
        isSuspended: nextSuspended,
        reason: nextSuspended ? reason?.trim() || undefined : undefined,
      }).unwrap();
      toast.success(
        nextSuspended
          ? `Driver ${res.driver.fullName} suspended.`
          : `Driver ${res.driver.fullName} reactivated.`,
      );
      onUpdated();
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Status update failed',
      );
    } finally {
      setBusy(false);
    }
  }

  const driver = detail?.driver;
  const initials = driver
    ? driver.fullName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('')
    : 'DR';

  return (
    <div className="space-y-5">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-700 hover:text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Drivers</span>
        </button>

        {driver && canVerifyDrivers && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={toggleVerified}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                driver.isVerified
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                  : 'bg-[#FDB82B] text-[#2B1D00] hover:bg-[#f0aa1e]'
              }`}
            >
              {driver.isVerified ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified Driver
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" /> Verify Driver
                </>
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={switchPaymentMode}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Payment View: {driver.paymentMode}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading && !detail ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
          Loading driver performance &amp; history...
        </div>
      ) : detail && driver ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Driver Profile Card */}
          <aside className="space-y-4 lg:col-span-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs">
              <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#0B2239] text-2xl font-extrabold text-[#FDB82B]">
                {initials}
                <span
                  className={`absolute right-0 bottom-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white ${
                    driver.isVerified ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-slate-900'
                  }`}
                >
                  {driver.isVerified ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  )}
                </span>
              </div>

              <h2 className="mt-3 text-lg font-bold text-slate-900">
                {driver.fullName}
              </h2>
              <span
                className={`mt-1 inline-block rounded-full px-3 py-0.5 text-[11px] font-bold ${
                  driver.isSuspended
                    ? 'bg-rose-100 text-rose-800'
                    : driver.isVerified
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {driver.isSuspended
                  ? 'Suspended'
                  : driver.isVerified
                    ? 'Verified Driver'
                    : 'Pending Verification'}
              </span>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-left text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    {driver.phone.startsWith('+')
                      ? driver.phone
                      : `+251${driver.phone}`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Car className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    {driver.carModel} ·{' '}
                    <span className="font-mono font-bold text-slate-800">
                      {driver.plateNumber}
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>Driver ID {driver.driverCode}</span>
                </div>
              </div>

              <div className="mt-5 rounded-2xl bg-amber-50/70 p-4">
                <div className="text-2xl font-extrabold text-slate-900">
                  {formatEtb(driver.balance)} Birr
                </div>
                <div className="mt-0.5 text-xs font-medium text-slate-500">
                  Current Balance
                </div>
                <button
                  type="button"
                  onClick={() => setTab('transactions')}
                  className="mt-3 w-full rounded-xl bg-[#0B2239] py-2.5 text-xs font-bold text-white transition hover:bg-[#133353]"
                >
                  View Wallet &amp; Transactions
                </button>
              </div>
            </div>
          </aside>

          {/* Right Workspace */}
          <section className="space-y-4 lg:col-span-9">
            {/* Top Tabs + Period Range Selector */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['overview', 'Performance Overview'],
                    ['routes', 'Routes & Activity'],
                    ['transactions', 'Transactions'],
                    ['profile', 'Profile'],
                    ['history', lang === 'am' ? 'ታሪክ' : 'History'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      tab === id
                        ? 'bg-[#FDB82B] text-[#2B1D00] shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    ['daily', 'Daily'],
                    ['weekly', 'Weekly'],
                    ['monthly', 'Monthly'],
                    ['custom', 'Custom Range'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRange(id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      range === id
                        ? 'bg-[#FDB82B] text-[#2B1D00] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {id === 'custom' && <Calendar className="h-3 w-3" />}
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {range === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-xs">
                <span className="font-bold text-slate-700">Custom Period:</span>
                <EthiopianDatePicker
                  align="left"
                  lang={lang}
                  label="From:"
                  value={customFrom}
                  onChange={setCustomFrom}
                />
                <EthiopianDatePicker
                  align="left"
                  lang={lang}
                  label="To:"
                  value={customTo}
                  onChange={setCustomTo}
                />
              </div>
            )}

            {/* 4 Period KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <PeriodKpiCard
                icon={MapPin}
                iconBg="bg-sky-100 text-sky-700"
                label="Total Trips"
                value={String(detail.periodSummary.totalTrips)}
                sub={`Lifetime: ${driver.totalTrips}`}
              />
              <PeriodKpiCard
                icon={Users}
                iconBg="bg-indigo-100 text-indigo-700"
                label="Total Passengers"
                value={String(detail.periodSummary.totalPassengers)}
                sub={`Lifetime: ${driver.totalPassengers}`}
              />
              <PeriodKpiCard
                icon={Wallet}
                iconBg="bg-emerald-100 text-emerald-700"
                label="Total Income"
                value={`${formatEtb(detail.periodSummary.totalIncome)} Birr`}
                sub={`Lifetime: ${formatEtb(driver.totalIncome)} Birr`}
              />
              <PeriodKpiCard
                icon={Route}
                iconBg="bg-amber-100 text-amber-700"
                label="Routes Covered"
                value={String(detail.periodSummary.routesCovered)}
                sub={`${detail.routes.length} configured`}
              />
            </div>

            {tab === 'overview' && (
              <>
                {/* Performance Trend Chart + Top Routes */}
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-slate-500" />
                        <h3 className="text-sm font-bold text-slate-900">
                          Performance Trend
                        </h3>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] font-bold">
                        <span className="inline-flex items-center gap-1.5 text-slate-600">
                          <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
                          Trips
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-600">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                          Income (Birr)
                        </span>
                      </div>
                    </div>

                    <DualTrendChart series={detail.trendSeries} lang={lang} />
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        Top Routes
                      </h3>
                      <button
                        type="button"
                        onClick={() => setTab('routes')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        View All <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    {detail.topRoutes.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-400">
                        No route trips recorded in this period
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3.5">
                        {detail.topRoutes.map((r, idx) => (
                          <div key={`${r.routeId ?? 'none'}-${idx}`} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="truncate font-semibold text-slate-800">
                                {r.label}
                              </span>
                              <span className="shrink-0 font-bold text-slate-700">
                                {r.sharePercent}% ({r.tripsCount})
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-[#0EA5E9]"
                                style={{ width: `${Math.max(6, r.sharePercent)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent Trips + Recent Transactions */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        Recent Trips ({detail.trips.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setTab('routes')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        View All <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    {detail.trips.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        No trips in selected period
                      </p>
                    ) : (
                      <div className="mt-3 divide-y divide-slate-100 text-xs">
                        {detail.trips.slice(0, 5).map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between gap-2 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-slate-800">
                                {t.route
                                  ? `${t.route.fromName} → ${t.route.toName}`
                                  : 'Custom / No route'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatAddisDate(t.startedAt)} · {t.ridersCount}{' '}
                                riders · {t.status}
                              </div>
                            </div>
                            <span className="shrink-0 font-bold text-slate-900">
                              {formatEtb(t.totalPaid)} Birr
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        Recent Transactions ({detail.transactions.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setTab('transactions')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        View All <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    {detail.transactions.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        No transactions in selected period
                      </p>
                    ) : (
                      <div className="mt-3 divide-y divide-slate-100 text-xs">
                        {detail.transactions.slice(0, 5).map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-2 py-2.5"
                          >
                            <div>
                              <div className="font-semibold text-slate-800">
                                {tx.type === 'WITHDRAWAL'
                                  ? 'Withdrawal'
                                  : tx.seatNumber
                                    ? `Fare · Seat #${tx.seatNumber}`
                                    : 'Fare Payment'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatAddisDate(tx.createdAt)} · {tx.status}
                              </div>
                            </div>
                            <span
                              className={`font-bold ${
                                tx.type === 'WITHDRAWAL'
                                  ? 'text-rose-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {tx.type === 'WITHDRAWAL' ? '-' : '+'}
                              {formatEtb(tx.amount)} Birr
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {tab === 'routes' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-slate-900">
                    Configured Routes &amp; Mid-Route Stops ({detail.routes.length})
                  </h3>
                  {detail.routes.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      No routes configured
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {detail.routes.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-xl border border-slate-200 p-3.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">
                                {r.fromName} → {r.toName}
                              </span>
                              {r.id === driver.activeRouteId && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  Active
                                </span>
                              )}
                            </div>
                            <span className="font-extrabold text-slate-800">
                              {formatEtb(r.fare)} Birr
                            </span>
                          </div>
                          {r.stops.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {r.stops.map((s) => (
                                <span
                                  key={s.id}
                                  className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600"
                                >
                                  {s.name}: {formatEtb(s.fare)} Birr
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-slate-900">
                    Trips History in Period ({detail.trips.length})
                  </h3>
                  {detail.trips.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-400">
                      No trips recorded for this date range
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                          <tr>
                            <th className="px-3 py-2.5">Started</th>
                            <th className="px-3 py-2.5">Route</th>
                            <th className="px-3 py-2.5">Passengers</th>
                            <th className="px-3 py-2.5">Total Paid</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-3 py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detail.trips.map((t) => (
                            <tr key={t.id}>
                              <td className="px-3 py-2.5 text-slate-600">
                                {formatAddisDate(t.startedAt)}
                              </td>
                              <td className="px-3 py-2.5 font-semibold text-slate-900">
                                {t.route
                                  ? `${t.route.fromName} → ${t.route.toName}`
                                  : 'Unassigned'}
                              </td>
                              <td className="px-3 py-2.5">
                                {t.ridersCount} / {t.seatCount} seats
                              </td>
                              <td className="px-3 py-2.5 font-bold text-emerald-600">
                                {formatEtb(t.totalPaid)} Birr
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    t.status === 'ACTIVE'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {t.status}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {t.status === 'ACTIVE' && canVerifyDrivers && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void finishTrip(t.id)}
                                    className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white"
                                  >
                                    Finish Trip
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <RouteHistorySection driverId={driver.id} lang={lang} />
              </div>
            )}

            {tab === 'transactions' && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">
                  Driver Transactions in Period ({detail.transactions.length})
                </h3>
                {detail.transactions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No transactions recorded for this date range
                  </p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Date &amp; Time</th>
                          <th className="px-3 py-2.5">Type</th>
                          <th className="px-3 py-2.5">Reference / Seat</th>
                          <th className="px-3 py-2.5">Amount</th>
                          <th className="px-3 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="px-3 py-2.5 text-slate-600">
                              {formatAddisDate(tx.createdAt)}
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                              {tx.type}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                              {tx.seatNumber ? `Seat #${tx.seatNumber}` : tx.reference ?? '-'}
                            </td>
                            <td
                              className={`px-3 py-2.5 font-bold ${
                                tx.type === 'WITHDRAWAL'
                                  ? 'text-rose-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {tx.type === 'WITHDRAWAL' ? '-' : '+'}
                              {formatEtb(tx.amount)} Birr
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                {tx.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'profile' && (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">
                  Driver Account &amp; Preferences
                </h3>
                <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                  <InfoCell label="Full Name" value={driver.fullName} />
                  <InfoCell
                    label="Phone"
                    value={
                      driver.phone.startsWith('+')
                        ? driver.phone
                        : `+251${driver.phone}`
                    }
                  />
                  <InfoCell label="Driver Code" value={driver.driverCode} />
                  <InfoCell label="Vehicle Model" value={driver.carModel} />
                  <InfoCell
                    label="Number of Seats"
                    value={String(driver.seatCount ?? '—')}
                  />
                  <InfoCell label="Plate Number" value={driver.plateNumber} />
                  <InfoCell label="Agent Code" value={driver.agentCode ?? 'None'} />
                  <InfoCell label="Payment View" value={driver.paymentMode} />
                  <InfoCell
                    label="Voice Alerts"
                    value={driver.voiceEnabled ? 'Enabled' : 'Off'}
                  />
                  <InfoCell
                    label="Account Status"
                    value={
                      driver.isSuspended
                        ? `Suspended${driver.suspendedReason ? ` (${driver.suspendedReason})` : ''}`
                        : 'Active'
                    }
                  />
                  <InfoCell
                    label="Registered"
                    value={formatAddisDate(driver.createdAt)}
                  />
                </div>

                {canVerifyDrivers && (
                  <div className="flex justify-end border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={toggleDriverSuspension}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                        driver.isSuspended
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" />{' '}
                      {driver.isSuspended ? 'Reactivate Driver' : 'Suspend Driver'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === 'history' && (
              <DriverHistorySection driverId={driver.id} lang={lang} />
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}

function PeriodKpiCard({
  icon: Icon,
  iconBg,
  label,
  value,
  sub,
}: {
  icon: typeof MapPin;
  iconBg: string;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500">{label}</div>
        <div className="mt-0.5 truncate text-lg font-extrabold text-slate-900">
          {value}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-slate-400">{sub}</div>
      </div>
    </div>
  );
}

function DualTrendChart({
  series,
  lang = 'en',
}: {
  series: DriverDetailResponse['trendSeries'];
  lang?: Lang;
}) {
  if (series.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-slate-400">
        No trend data for selected period
      </div>
    );
  }

  const w = 520;
  const h = 190;
  const padX = 28;
  const padTop = 18;
  const padBottom = 26;
  const plotW = w - padX * 2;
  const plotH = h - padTop - padBottom;

  const maxTrips = Math.max(1, ...series.map((d) => d.trips));
  const maxIncome = Math.max(1, ...series.map((d) => d.income));
  const stepX = series.length > 1 ? plotW / (series.length - 1) : 0;

  const toPoints = (getter: (d: (typeof series)[number]) => number, maxVal: number) =>
    series.map((d, idx) => {
      const x = series.length === 1 ? w / 2 : padX + idx * stepX;
      const y = padTop + plotH - (getter(d) / maxVal) * plotH;
      return { x, y, item: d };
    });

  const tripPts = toPoints((d) => d.trips, maxTrips);
  const incomePts = toPoints((d) => d.income, maxIncome);
  const toPath = (pts: typeof tripPts) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
          const y = padTop + plotH * pct;
          return (
            <line
              key={pct}
              x1={padX}
              x2={w - padX}
              y1={y}
              y2={y}
              stroke="#E2E8F0"
              strokeDasharray="3 3"
            />
          );
        })}

        {incomePts.length > 1 && (
          <path
            d={toPath(incomePts)}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {tripPts.length > 1 && (
          <path
            d={toPath(tripPts)}
            fill="none"
            stroke="#0284C7"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {incomePts.map((p, i) => (
          <circle
            key={`inc-${i}`}
            cx={p.x}
            cy={p.y}
            r="3.5"
            fill="#F59E0B"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          >
            <title>{`${p.item.label}: ${formatEtb(p.item.income)} Birr`}</title>
          </circle>
        ))}

        {tripPts.map((p, i) => (
          <circle
            key={`trp-${i}`}
            cx={p.x}
            cy={p.y}
            r="3.5"
            fill="#0284C7"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          >
            <title>{`${p.item.label}: ${p.item.trips} trips`}</title>
          </circle>
        ))}

        {tripPts.map((p, i) => {
          if (series.length > 10 && i % 2 !== 0 && i !== series.length - 1) {
            return null;
          }
          const tickLabel =
            /^\d{2}-\d{2}$/.test(p.item.label) && /^\d{4}-\d{2}-\d{2}$/.test(p.item.key)
              ? formatEthiopianShortYmd(p.item.key, lang)
              : p.item.label;
          return (
            <text
              key={`lbl-${i}`}
              x={p.x}
              y={h - 6}
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-semibold"
            >
              {tickLabel}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <div className="text-[11px] font-semibold text-slate-400">{label}</div>
      <div className="mt-0.5 font-bold text-slate-900">{value}</div>
    </div>
  );
}
