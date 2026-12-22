import { CheckCircle2, Eye, Search, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DriverDetailModal } from '../../components/admin/DriverDetailModal';
import { adminApiRequest, formatEtb } from '../../lib/api';
import type { DriverSummary } from '../../types';

export function DriversPage() {
  const [drivers, setDrivers] = useState<DriverSummary[]>([]);
  const [search, setSearch] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'true' | 'false'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        search,
        verified: verifiedFilter,
      });
      const res = await adminApiRequest<{ drivers: DriverSummary[] }>(
        `/admin/drivers?${qs.toString()}`,
      );
      setDrivers(res.drivers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load drivers');
    } finally {
      setLoading(false);
    }
  }, [search, verifiedFilter]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Drivers</h1>
        <p className="text-sm text-slate-500">
          Inspect driver profiles, vehicle plates, verification status, and balances
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-64 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, plate, or driver ID..."
            className="w-full bg-transparent text-sm text-slate-800 outline-none"
          />
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {(['all', 'true', 'false'] as const).map((val) => (
            <button
              key={val}
              onClick={() => setVerifiedFilter(val)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                verifiedFilter === val
                  ? 'bg-[#FDB82B] text-[#2B1D00]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {val === 'all' ? 'All' : val === 'true' ? 'Verified' : 'Unverified'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3.5">Driver</th>
                <th className="px-5 py-3.5">Vehicle</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Balance</th>
                <th className="px-5 py-3.5">Total Income</th>
                <th className="px-5 py-3.5">Trips</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    Loading drivers...
                  </td>
                </tr>
              ) : drivers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    No matching drivers found
                  </td>
                </tr>
              ) : (
                drivers.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{d.fullName}</div>
                      <div className="text-xs text-slate-500">
                        +251{d.phone} · ID {d.driverCode}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-800">{d.carModel}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {d.plateNumber}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      {d.isVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          <ShieldAlert className="h-3.5 w-3.5" /> Pending
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800">
                      {formatEtb(d.balance)} Birr
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-emerald-600">
                      {formatEtb(d.totalIncome)} Birr
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {d.totalTrips} ({d.totalPassengers} riders)
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => setSelectedId(d.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <DriverDetailModal
        driverId={selectedId}
        onClose={() => setSelectedId(null)}
        onUpdated={load}
      />
    </div>
  );
}
