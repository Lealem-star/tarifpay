import { AlertTriangle, History, RefreshCw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from '../../components/ToastProvider';
import { WithdrawalsHistorySection } from '../../components/admin/WithdrawalsHistorySection';
import { formatAddisDate, formatEtb } from '../../lib/api';
import {
  useCreateRefundRequestMutation,
  useGetAdminTransactionsQuery,
  useUpdateTransactionStatusMutation,
} from '../../store/api/tarifpayApi';
import type { Lang, StaffPermission } from '../../types';

export type LedgerMode = 'FARE' | 'WITHDRAWAL';

type StatusFilter = 'ALL' | 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export function TransactionsLedgerView({
  mode,
  lang = 'en',
  permissions = [],
}: {
  mode: LedgerMode;
  lang?: Lang;
  permissions?: StaffPermission[];
}) {
  const canRequestRefund = permissions.includes('REFUNDS_REQUEST');
  const canViewFinance = permissions.includes('FINANCIAL_SUMMARY_VIEW');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [subTab, setSubTab] = useState<'ledger' | 'history'>('ledger');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  const isWithdrawal = mode === 'WITHDRAWAL';

  const {
    data,
    isFetching: loading,
    error: queryError,
    refetch,
  } = useGetAdminTransactionsQuery({
    type: mode,
    status: statusFilter,
    search: debouncedSearch,
  });

  const [createRefund] = useCreateRefundRequestMutation();
  const [updateTxStatus] = useUpdateTransactionStatusMutation();

  const transactions = data?.transactions ?? [];
  const commissionSummary = data?.commissionSummary ?? null;
  const error =
    queryError && 'message' in queryError
      ? queryError.message
      : queryError
        ? isWithdrawal
          ? 'Failed to load withdrawals'
          : 'Failed to load transactions'
        : null;

  async function requestRefundForOrder(orderRef: string) {
    const reason = window.prompt(
      `Submit refund request for payment order ${orderRef}. Enter reason (min 5 characters):`,
    );
    if (reason === null) return;
    if (reason.trim().length < 5) {
      toast.warning('Enter a refund reason of at least 5 characters.');
      return;
    }
    try {
      await createRefund({
        merchOrderId: orderRef,
        reason: reason.trim(),
      }).unwrap();
      toast.success(
        `Refund request submitted for ${orderRef}. Review it in the Refunds tab.`,
      );
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not submit refund request',
      );
    }
  }

  async function updateStatus(
    id: string,
    status: 'PROCESSING' | 'COMPLETED' | 'FAILED',
  ) {
    let reference: string | undefined;
    let reason: string | undefined;

    if (status === 'COMPLETED') {
      const refInput = window.prompt(
        'Enter verified external transfer / payout reference (min 3 characters):',
      );
      if (refInput === null) return;
      if (refInput.trim().length < 3) {
        toast.warning(
          'A verified transfer or payout reference (min 3 characters) is required to mark a withdrawal COMPLETED.',
        );
        return;
      }
      reference = refInput.trim();
    } else if (status === 'FAILED') {
      const reasonInput = window.prompt(
        'Enter verified failure reason (driver balance will be restored once):',
        'Bank/wallet payout rejected',
      );
      if (reasonInput === null) return;
      reason = reasonInput.trim() || 'Payout failed — verified reversal';
    }

    try {
      await updateTxStatus({ id, status, reference, reason }).unwrap();
      toast.success(`Withdrawal marked ${status}.`);
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Status update failed',
      );
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isWithdrawal ? 'Withdrawals' : 'Transactions'}
          </h1>
          <p className="text-sm text-slate-500">
            {isWithdrawal
              ? 'Review and settle driver withdrawal payout requests'
              : 'Audit passenger fare payments across active and completed trips'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isWithdrawal && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setSubTab('ledger')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  subTab === 'ledger'
                    ? 'bg-[#0B2239] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {lang === 'am' ? 'የወጪ ጥያቄዎች' : 'Withdrawals Queue'}
              </button>
              <button
                type="button"
                onClick={() => setSubTab('history')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  subTab === 'history'
                    ? 'bg-[#0B2239] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                {lang === 'am' ? 'የሁኔታ ታሪክ' : 'Status History'}
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {isWithdrawal && subTab === 'history' ? (
        <WithdrawalsHistorySection lang={lang} />
      ) : (
        <>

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
          {(['ALL', 'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                statusFilter === s
                  ? 'bg-[#FDB82B] text-[#2B1D00]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {s === 'ALL'
                ? 'All'
                : s === 'PENDING'
                  ? 'Pending'
                  : s === 'PROCESSING'
                    ? 'Processing'
                    : s === 'COMPLETED'
                      ? 'Completed'
                      : 'Failed'}
            </button>
          ))}
        </div>
      </div>

      {!isWithdrawal && canViewFinance && commissionSummary && !commissionSummary.commissionConfigured && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Commission agreement is not configured yet. Live AddisPay payments remain blocked until Finance Officer saves the commission rate in Settings.
          </span>
        </div>
      )}

      {!isWithdrawal && canViewFinance && commissionSummary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">
              Gross Fares
            </div>
            <div className="mt-1 text-lg font-extrabold text-slate-900">
              {formatEtb(commissionSummary.grossTotal)} Birr
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">
              Driver Net Credited
            </div>
            <div className="mt-1 text-lg font-extrabold text-emerald-700">
              {formatEtb(commissionSummary.driverNetTotal)} Birr
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">
              Total Commission
            </div>
            <div className="mt-1 text-lg font-extrabold text-amber-700">
              {formatEtb(commissionSummary.commissionTotal)} Birr
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">
              Commission Split
            </div>
            <div className="mt-1 text-xs font-bold text-slate-700">
              AddisPay: {formatEtb(commissionSummary.addispayShareTotal)} · TarifPay:{' '}
              {formatEtb(commissionSummary.tarifpayShareTotal)} Birr
            </div>
          </div>
        </div>
      )}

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
                {!isWithdrawal && <th className="px-5 py-3.5">Seat</th>}
                <th className="px-5 py-3.5">
                  {isWithdrawal
                    ? 'Amount'
                    : canViewFinance
                      ? 'Driver Net / Gross'
                      : 'Fare Amount'}
                </th>
                {!isWithdrawal && canViewFinance && (
                  <th className="px-5 py-3.5">Commission Split</th>
                )}
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">
                  {isWithdrawal ? 'Payout / Reference' : 'Reference'}
                </th>
                <th className="px-5 py-3.5">Date</th>
                {(isWithdrawal || canRequestRefund) && (
                  <th className="px-5 py-3.5 text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={isWithdrawal ? 6 : canRequestRefund ? 8 : 7}
                    className="px-5 py-12 text-center text-slate-500"
                  >
                    {isWithdrawal
                      ? 'Loading withdrawals...'
                      : 'Loading transactions...'}
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={isWithdrawal ? 6 : canRequestRefund ? 8 : 7}
                    className="px-5 py-12 text-center text-slate-500"
                  >
                    {isWithdrawal
                      ? 'No withdrawals found'
                      : 'No transactions found'}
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
                        {tx.driver?.phone
                          ? tx.driver.phone.startsWith('+')
                            ? tx.driver.phone
                            : `+251${tx.driver.phone}`
                          : '—'}{' '}
                        · {tx.driver?.plateNumber}
                      </div>
                    </td>
                    {!isWithdrawal && (
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                          {tx.seatNumber ? `Seat ${tx.seatNumber}` : 'Fare'}
                        </span>
                      </td>
                    )}
                    <td
                      className={`px-5 py-3.5 font-bold ${
                        isWithdrawal ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      <div>
                        {isWithdrawal ? '−' : '+'}
                        {formatEtb(tx.amount)} Birr
                      </div>
                      {!isWithdrawal &&
                        tx.grossAmount !== undefined &&
                        tx.grossAmount !== tx.amount && (
                          <div className="text-[11px] font-medium text-slate-500">
                            Gross: {formatEtb(tx.grossAmount)} Birr
                          </div>
                        )}
                    </td>
                    {!isWithdrawal && canViewFinance && (
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {tx.commissionAmount && tx.commissionAmount > 0 ? (
                          <div>
                            <div className="font-bold text-slate-800">
                              {formatEtb(tx.commissionAmount)} Birr (
                              {(tx.commissionPercentApplied ?? 0).toFixed(2)}%)
                            </div>
                            <div className="text-[11px] text-slate-500">
                              AP {formatEtb(tx.addispayShareAmount ?? 0)} · TP{' '}
                              {formatEtb(tx.tarifpayShareAmount ?? 0)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">0.00 Birr</span>
                        )}
                      </td>
                    )}
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          tx.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : tx.status === 'PROCESSING'
                              ? 'bg-sky-50 text-sky-700'
                              : tx.status === 'FAILED'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {tx.status}
                      </span>
                      {tx.failureReason && (
                        <div className="mt-1 max-w-44 truncate text-[11px] text-rose-600" title={tx.failureReason}>
                          {tx.failureReason}
                        </div>
                      )}
                      {tx.balanceRestoredAt && (
                        <div className="mt-0.5 text-[10px] font-semibold text-slate-500">
                          Balance restored
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                      {tx.reference ?? '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatAddisDate(tx.createdAt, lang)}
                    </td>
                    {!isWithdrawal && canRequestRefund && (
                      <td className="px-5 py-3.5 text-right">
                        {tx.type === 'FARE' &&
                        tx.status === 'COMPLETED' &&
                        tx.reference ? (
                          <button
                            type="button"
                            onClick={() => void requestRefundForOrder(tx.reference!)}
                            className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100"
                          >
                            Request Refund
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    )}
                    {isWithdrawal && (
                      <td className="px-5 py-3.5 text-right">
                        {tx.status === 'PENDING' || tx.status === 'PROCESSING' ? (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {tx.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => updateStatus(tx.id, 'PROCESSING')}
                                className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 hover:bg-sky-100"
                              >
                                Processing
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => updateStatus(tx.id, 'COMPLETED')}
                              className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => updateStatus(tx.id, 'FAILED')}
                              className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Fail &amp; Restore
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">
                            Finalized
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

export function TransactionsPage({
  lang = 'en',
  permissions = [],
}: {
  lang?: Lang;
  permissions?: StaffPermission[];
}) {
  return (
    <TransactionsLedgerView
      mode="FARE"
      lang={lang}
      permissions={permissions}
    />
  );
}
