import { Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminApiRequest, formatAddisDate, formatEtb } from '../../lib/api';
import type { AdminTransactionItem } from '../../types';

export function TransactionsPage() {
  const [transactions, setTransactions] = useState<AdminTransactionItem[]>([]);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FARE' | 'WITHDRAWAL'>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ type: typeFilter, search });
      const res = await adminApiRequest<{ transactions: AdminTransactionItem[] }>(
        `/admin/transactions?${qs.toString()}`,
      );
      setTransactions(res.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  async function updateStatus(
    id: string,
    status: 'COMPLETED' | 'FAILED',
  ) {
    try {
      await adminApiRequest(`/admin/transactions/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Transactions & Withdrawals</h1>
        <p className="text-sm text-slate-500">
          Audit passenger fare deposits and manage driver withdrawal payouts
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-64 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search driver name, phone, or plate..."
            className="w-full bg-transparent text-sm text-slate-800 outline-none"
          />
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {(['ALL', 'FARE', 'WITHDRAWAL'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                typeFilter === t
                  ? 'bg-[#FDB82B] text-[#2B1D00]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t === 'ALL' ? 'All' : t === 'FARE' ? 'Fares' : 'Withdrawals'}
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
                <th className="px-5 py-3.5">Type</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Date (EAT)</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    Loading transactions...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    No transactions found
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {tx.driver?.fullName ?? 'Driver'}
                      </div>
                      <div className="text-xs text-slate-500">
                        +251{tx.driver?.phone} · {tx.driver?.plateNumber}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          tx.type === 'WITHDRAWAL'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {tx.type === 'WITHDRAWAL'
                          ? 'Withdrawal'
                          : `Fare${tx.seatNumber ? ` · Seat ${tx.seatNumber}` : ''}`}
                      </span>
                    </td>
                    <td
                      className={`px-5 py-3.5 font-bold ${
                        tx.type === 'WITHDRAWAL' ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {tx.type === 'WITHDRAWAL' ? '−' : '+'}
                      {formatEtb(tx.amount)} Birr
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          tx.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : tx.status === 'FAILED'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatAddisDate(tx.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {tx.type === 'WITHDRAWAL' ? (
                        <div className="inline-flex gap-1.5">
                          {tx.status !== 'COMPLETED' && (
                            <button
                              onClick={() => updateStatus(tx.id, 'COMPLETED')}
                              className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                            >
                              Complete
                            </button>
                          )}
                          {tx.status !== 'FAILED' && (
                            <button
                              onClick={() => updateStatus(tx.id, 'FAILED')}
                              className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Refund / Fail
                            </button>
                          )}
                        </div>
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
