import { CheckCircle2, ShieldAlert, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApiRequest, formatAddisDate, formatEtb } from '../../lib/api';
import type { DriverDetailResponse } from '../../types';

interface DriverDetailModalProps {
  driverId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function DriverDetailModal({
  driverId,
  onClose,
  onUpdated,
}: DriverDetailModalProps) {
  const [detail, setDetail] = useState<DriverDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!driverId) return;
    let active = true;
    setLoading(true);
    setError(null);
    adminApiRequest<DriverDetailResponse>(`/admin/drivers/${driverId}`)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load driver');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [driverId]);

  if (!driverId) return null;

  async function toggleVerified() {
    if (!detail) return;
    setBusy(true);
    try {
      const res = await adminApiRequest<{ driver: DriverDetailResponse['driver'] }>(
        `/admin/drivers/${detail.driver.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isVerified: !detail.driver.isVerified }),
        },
      );
      setDetail({ ...detail, driver: res.driver });
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  async function switchPaymentMode() {
    if (!detail) return;
    const next = detail.driver.paymentMode === 'ADVANCED' ? 'BASIC' : 'ADVANCED';
    setBusy(true);
    try {
      const res = await adminApiRequest<{ driver: DriverDetailResponse['driver'] }>(
        `/admin/drivers/${detail.driver.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ paymentMode: next }),
        },
      );
      setDetail({ ...detail, driver: res.driver });
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  async function deleteDriver() {
    if (!detail) return;
    if (!window.confirm(`Delete driver ${detail.driver.fullName}? This cannot be undone.`)) {
      return;
    }
    setBusy(true);
    try {
      await adminApiRequest(`/admin/drivers/${detail.driver.id}`, { method: 'DELETE' });
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900">Driver Profile</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {loading && <div className="py-12 text-center text-slate-500">Loading driver details...</div>}
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {detail && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-[#111A2E] p-5 text-white">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-xl font-bold">{detail.driver.fullName}</h3>
                    <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                      ID: {detail.driver.driverCode}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-300">
                    +251{detail.driver.phone} · {detail.driver.carModel} ·{' '}
                    <span className="font-mono font-semibold text-white">
                      {detail.driver.plateNumber}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={busy}
                    onClick={toggleVerified}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                      detail.driver.isVerified
                        ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                        : 'bg-amber-400 text-slate-900 hover:bg-amber-300'
                    }`}
                  >
                    {detail.driver.isVerified ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Verified
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-4 w-4" /> Verify Driver
                      </>
                    )}
                  </button>
                  <button
                    disabled={busy}
                    onClick={switchPaymentMode}
                    className="rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    View: {detail.driver.paymentMode}
                  </button>
                  <button
                    disabled={busy}
                    onClick={deleteDriver}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/30"
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <div className="text-xs text-slate-500">Wallet Balance</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {formatEtb(detail.driver.balance)} Birr
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <div className="text-xs text-slate-500">Total Income</div>
                  <div className="mt-1 text-lg font-bold text-emerald-600">
                    {formatEtb(detail.driver.totalIncome)} Birr
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <div className="text-xs text-slate-500">Passengers</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {detail.driver.totalPassengers}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <div className="text-xs text-slate-500">Trips</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {detail.driver.totalTrips}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-sm font-bold text-slate-800">
                  Routes ({detail.routes.length})
                </h4>
                <div className="space-y-2">
                  {detail.routes.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">
                          {r.fromName} → {r.toName}
                        </span>
                        {r.id === detail.driver.activeRouteId && (
                          <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-slate-700">
                        {formatEtb(r.fare)} Birr
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-sm font-bold text-slate-800">
                  Recent Transactions ({detail.transactions.length})
                </h4>
                {detail.transactions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-500">
                    No transactions yet
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {detail.transactions.slice(0, 8).map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between px-4 py-2.5 text-sm"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            {tx.type === 'WITHDRAWAL'
                              ? 'Withdrawal'
                              : tx.seatNumber
                                ? `Fare · Seat ${tx.seatNumber}`
                                : 'Fare payment'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatAddisDate(tx.createdAt)} · {tx.status}
                          </div>
                        </div>
                        <div
                          className={`font-bold ${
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
