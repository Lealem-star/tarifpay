import { Activity, Banknote, Car, RefreshCw, Users, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminApiRequest, formatAddisDate, formatEtb } from '../../lib/api';
import type { OverviewResponse } from '../../types';

export function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiRequest<OverviewResponse>('/admin/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const maxDayAmount =
    data?.dailyRevenue.reduce((m, d) => Math.max(m, d.amount), 0) || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Overview</h1>
          <p className="text-sm text-slate-500">
            Live fleet activity, fare collection, and TiDB wallet balances
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              icon={Users}
              label="Total Drivers"
              value={String(data.stats.totalDrivers)}
              sub={`${data.stats.verifiedDrivers} verified · ${data.stats.totalRoutes} routes`}
              accent="bg-amber-100 text-amber-800"
            />
            <KpiCard
              icon={Banknote}
              label="Gross Fare Volume"
              value={`${formatEtb(data.stats.grossVolume)} Birr`}
              sub={`${data.stats.totalTransactions} total transactions`}
              accent="bg-emerald-100 text-emerald-700"
            />
            <KpiCard
              icon={Car}
              label="Active Trips"
              value={String(data.stats.activeTrips)}
              sub={`${data.stats.totalTrips} total trips recorded`}
              accent="bg-sky-100 text-sky-700"
            />
            <KpiCard
              icon={Wallet}
              label="Driver Wallet Balances"
              value={`${formatEtb(data.stats.totalDriverBalances)} Birr`}
              sub={`${formatEtb(data.stats.totalWithdrawn)} Birr withdrawn`}
              accent="bg-purple-100 text-purple-700"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    7-Day Fare Revenue (ETB)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Daily fare collections in East Africa Time (EAT)
                  </p>
                </div>
                <Activity className="h-5 w-5 text-[#FDB82B]" />
              </div>

              <div className="flex h-52 items-end gap-3 pt-4">
                {data.dailyRevenue.map((d) => {
                  const heightPct = Math.max(6, Math.round((d.amount / maxDayAmount) * 100));
                  return (
                    <div
                      key={d.date}
                      className="flex flex-1 flex-col items-center gap-2"
                    >
                      <div className="text-[11px] font-bold text-slate-600">
                        {d.amount > 0 ? formatEtb(d.amount) : '0'}
                      </div>
                      <div className="flex h-36 w-full items-end rounded-xl bg-slate-100 p-1">
                        <div
                          className="w-full rounded-lg bg-[#FDB82B] transition-all"
                          style={{ height: `${heightPct}%` }}
                          title={`${d.date}: ${formatEtb(d.amount)} Birr (${d.count} fares)`}
                        />
                      </div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {d.date.slice(5)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <h2 className="mb-4 text-base font-bold text-slate-900">
                Recent Transactions
              </h2>
              {data.recentTransactions.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  No transactions yet
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentTransactions.slice(0, 6).map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between py-2.5 text-sm"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-semibold text-slate-800">
                          {tx.driver?.fullName ?? 'Driver'}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            · {tx.type === 'WITHDRAWAL' ? 'Withdraw' : `Seat ${tx.seatNumber ?? '-'}`}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatAddisDate(tx.createdAt)}
                        </div>
                      </div>
                      <div
                        className={`shrink-0 font-bold ${
                          tx.type === 'WITHDRAWAL'
                            ? 'text-rose-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {tx.type === 'WITHDRAWAL' ? '−' : '+'}
                        {formatEtb(tx.amount)} Birr
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  sub: string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
          {label}
        </span>
        <span className={`rounded-xl p-2 ${accent}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
      </div>
      <div className="mt-3 text-2xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{sub}</div>
    </div>
  );
}
