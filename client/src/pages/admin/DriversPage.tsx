import {
  Activity,
  CheckCircle2,
  Eye,
  History,
  Search,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DriverHistorySection } from '../../components/admin/DriverHistorySection';
import { DriverPerformanceView } from '../../components/admin/DriverPerformanceView';
import { RouteHistorySection } from '../../components/admin/RouteHistorySection';
import { formatEtb } from '../../lib/api';
import { useGetAdminDriversQuery } from '../../store/api/tarifpayApi';
import type { Lang, StaffPermission } from '../../types';

const PAGE_SIZE = 10;

export function DriversPage({
  lang = 'en',
  permissions = [],
}: {
  lang?: Lang;
  permissions?: StaffPermission[];
}) {
  const canVerifyDrivers = permissions.includes('DRIVERS_VERIFY');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'true' | 'false'>('all');
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'list' | 'history' | 'routes'>('list');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  const {
    data,
    isFetching: loading,
    error: queryError,
    refetch,
  } = useGetAdminDriversQuery({
    search: debouncedSearch,
    verified: verifiedFilter,
    vehicle: vehicleFilter,
  });

  const drivers = data?.drivers ?? [];
  const summary = data?.summary ?? null;
  const error =
    queryError && 'message' in queryError
      ? queryError.message
      : queryError
        ? 'Failed to load drivers'
        : null;

  if (selectedId) {
    return (
      <DriverPerformanceView
        driverId={selectedId}
        onBack={() => setSelectedId(null)}
        onUpdated={() => {
          void refetch();
        }}
        lang={lang}
        canVerifyDrivers={canVerifyDrivers}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(drivers.length / PAGE_SIZE));
  const pagedDrivers = drivers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const vehicleOptions = Array.from(
    new Set([
      'Bajaji',
      'Lada',
      'Taxi',
      'Meter Taxi',
      'Dolphin',
      'Abadula',
      'Bus',
      ...drivers.map((d) => d.carModel),
    ]),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Drivers</h1>
          <p className="text-sm text-slate-500">
            Manage registered drivers and inspect daily, weekly, monthly, and custom performance
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'list'
                ? 'bg-[#0B2239] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {lang === 'am' ? 'የአሽከርካሪዎች ዝርዝር' : 'Fleet List'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'history'
                ? 'bg-[#0B2239] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {lang === 'am' ? 'የአሽከርካሪዎች ታሪክ' : 'Drivers History'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('routes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'routes'
                ? 'bg-[#0B2239] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {lang === 'am' ? 'መስመሮች እና ታሪፍ' : 'Routes & Fares History'}
          </button>
        </div>
      </div>

      {subTab === 'history' ? (
        <DriverHistorySection lang={lang} />
      ) : subTab === 'routes' ? (
        <RouteHistorySection lang={lang} />
      ) : (
        <>

      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DriverStatCard
          icon={Users}
          iconBg="bg-sky-100 text-sky-700"
          label="Total Drivers"
          value={String(summary?.totalDrivers ?? drivers.length)}
        />
        <DriverStatCard
          icon={CheckCircle2}
          iconBg="bg-emerald-100 text-emerald-700"
          label="Verified Drivers"
          value={String(
            summary?.verifiedDrivers ??
              drivers.filter((d) => d.isVerified).length,
          )}
        />
        <DriverStatCard
          icon={Activity}
          iconBg="bg-amber-100 text-amber-700"
          label="Active Today"
          value={String(summary?.activeToday ?? 0)}
        />
        <DriverStatCard
          icon={Wallet}
          iconBg="bg-indigo-100 text-indigo-700"
          label="Total Earnings (This Month)"
          value={`${formatEtb(summary?.monthlyEarnings ?? 0)} Birr`}
        />
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-64 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, ID, or vehicle plate..."
            className="w-full bg-transparent text-sm text-slate-800 outline-none"
          />
        </div>

        <select
          value={verifiedFilter}
          onChange={(e) => {
            setVerifiedFilter(e.target.value as 'all' | 'true' | 'false');
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs outline-none"
        >
          <option value="all">All Status</option>
          <option value="true">Verified</option>
          <option value="false">Pending</option>
        </select>

        <select
          value={vehicleFilter}
          onChange={(e) => {
            setVehicleFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs outline-none"
        >
          <option value="all">All Vehicles</option>
          {vehicleOptions.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Drivers Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3.5">#</th>
                <th className="px-4 py-3.5">Driver</th>
                <th className="px-4 py-3.5">Phone</th>
                <th className="px-4 py-3.5">Vehicle</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Balance</th>
                <th className="px-4 py-3.5">Total Income</th>
                <th className="px-4 py-3.5">Trips</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-slate-500">
                    Loading drivers...
                  </td>
                </tr>
              ) : pagedDrivers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-slate-500">
                    No matching drivers found
                  </td>
                </tr>
              ) : (
                pagedDrivers.map((d, idx) => {
                  const rowNum = (page - 1) * PAGE_SIZE + idx + 1;
                  const initials = d.fullName
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? '')
                    .join('');
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-semibold text-slate-500">
                        {rowNum}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B2239] text-xs font-extrabold text-[#FDB82B]">
                            {initials}
                          </span>
                          <div>
                            <div className="font-semibold text-slate-900">
                              {d.fullName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              ID {d.driverCode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {d.phone.startsWith('+') ? d.phone : `+251${d.phone}`}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-medium text-slate-800">
                          {d.carModel}
                        </span>{' '}
                        <span className="text-slate-300">·</span>{' '}
                        <span className="font-mono text-xs text-slate-600">
                          {d.plateNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {d.isSuspended ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                            <ShieldAlert className="h-3.5 w-3.5" /> Suspended
                          </span>
                        ) : d.isVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            <ShieldAlert className="h-3.5 w-3.5" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-800">
                        {formatEtb(d.balance)} Birr
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-emerald-600">
                        {formatEtb(d.totalIncome)} Birr
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-700">
                        {d.totalTrips}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedId(d.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FDB82B] px-3.5 py-1.5 text-xs font-extrabold text-[#2B1D00] shadow-2xs transition hover:bg-[#f0aa1e]"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>
            Showing {drivers.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, drivers.length)} of {drivers.length}{' '}
            drivers
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-700 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="rounded-lg bg-[#0B2239] px-2.5 py-1 font-bold text-white">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

function DriverStatCard({
  icon: Icon,
  iconBg,
  label,
  value,
}: {
  icon: typeof Users;
  iconBg: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500">{label}</div>
        <div className="mt-0.5 truncate text-xl font-extrabold text-slate-900">
          {value}
        </div>
      </div>
    </div>
  );
}
