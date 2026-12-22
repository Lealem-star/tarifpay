import { CheckCircle, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminApiRequest, formatAddisDate, formatEtb } from '../../lib/api';
import type { AdminTripItem } from '../../types';

export function TripsPage() {
  const [trips, setTrips] = useState<AdminTripItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'FINISHED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiRequest<{ trips: AdminTripItem[] }>(
        `/admin/trips?status=${statusFilter}`,
      );
      setTrips(res.trips);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trips');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function finishTrip(tripId: string) {
    try {
      await adminApiRequest(`/admin/trips/${tripId}/finish`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finish trip');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Trips & Seat Map</h1>
          <p className="text-sm text-slate-500">
            Monitor live active vehicle trips and seat occupancy across the fleet
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            {(['ALL', 'ACTIVE', 'FINISHED'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  statusFilter === s
                    ? 'bg-[#FDB82B] text-[#2B1D00]'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s === 'ALL' ? 'All' : s === 'ACTIVE' ? 'Active' : 'Finished'}
              </button>
            ))}
          </div>
          <button
            onClick={load}
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-xs hover:bg-slate-50"
            aria-label="Refresh trips"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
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
                <th className="px-5 py-3.5">Route</th>
                <th className="px-5 py-3.5">Seats</th>
                <th className="px-5 py-3.5">Collected</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Started</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    Loading trips...
                  </td>
                </tr>
              ) : trips.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    No trips found
                  </td>
                </tr>
              ) : (
                trips.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {t.driver?.fullName ?? 'Driver'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.driver?.carModel} · {t.driver?.plateNumber}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      {t.route ? `${t.route.fromName} → ${t.route.toName}` : '—'}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {t.seats.map((paid, idx) => (
                          <span
                            key={idx}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold ${
                              paid
                                ? 'bg-emerald-500 text-white'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-900">
                      {formatEtb(t.totalPaid)} Birr{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({t.ridersCount} riders)
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          t.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatAddisDate(t.startedAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {t.status === 'ACTIVE' ? (
                        <button
                          onClick={() => finishTrip(t.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <CheckCircle className="h-3.5 w-3.5" /> Finish
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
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
