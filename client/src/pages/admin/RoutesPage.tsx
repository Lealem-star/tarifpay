import { Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminApiRequest, formatEtb } from '../../lib/api';
import type { AdminRouteItem } from '../../types';

export function RoutesPage() {
  const [routes, setRoutes] = useState<AdminRouteItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ search });
      const res = await adminApiRequest<{ routes: AdminRouteItem[] }>(
        `/admin/routes?${qs.toString()}`,
      );
      setRoutes(res.routes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load routes');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Routes Directory</h1>
        <p className="text-sm text-slate-500">
          Configured transport corridors, main fares, and mid-route stops
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
        <Search className="h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search origin, destination, driver, or plate..."
          className="w-full bg-transparent text-sm text-slate-800 outline-none"
        />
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
                <th className="px-5 py-3.5">Corridor</th>
                <th className="px-5 py-3.5">Main Fare</th>
                <th className="px-5 py-3.5">Mid-Route Stops</th>
                <th className="px-5 py-3.5">Driver</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    Loading routes...
                  </td>
                </tr>
              ) : routes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    No routes found
                  </td>
                </tr>
              ) : (
                routes.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {r.fromName} → {r.toName}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-800">
                      {formatEtb(r.fare)} Birr
                    </td>
                    <td className="px-5 py-3.5">
                      {r.stops.length === 0 ? (
                        <span className="text-xs text-slate-400">Direct</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {r.stops.map((s) => (
                            <span
                              key={s.id}
                              className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                            >
                              {s.name} ({formatEtb(s.fare)})
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-800">
                        {r.driver?.fullName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {r.driver?.plateNumber} · ID {r.driver?.driverCode}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      {r.isActive ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                          In use
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                          Saved
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
