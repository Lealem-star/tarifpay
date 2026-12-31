import {
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { toast } from '../../components/ToastProvider';
import { RefundsHistorySection } from '../../components/admin/RefundsHistorySection';
import { formatAddisDate, formatEtb } from '../../lib/api';
import {
  useApproveRefundRequestMutation,
  useCompleteRefundRequestMutation,
  useCreateRefundRequestMutation,
  useGetAdminRefundRequestsQuery,
  useRejectRefundRequestMutation,
} from '../../store/api/tarifpayApi';
import type {
  AdminRefundRequestItem,
  AdminUser,
  Lang,
  RefundRequestStatus,
  StaffPermission,
} from '../../types';

interface RefundsPageProps {
  admin: AdminUser;
  permissions: StaffPermission[];
  lang?: Lang;
}

type FilterStatus = 'ALL' | RefundRequestStatus;

export function RefundsPage({
  admin,
  permissions,
  lang = 'en',
}: RefundsPageProps) {
  const canRequest = permissions.includes('REFUNDS_REQUEST');
  const canApprove = permissions.includes('REFUNDS_APPROVE');
  const canViewFinance = permissions.includes('FINANCIAL_SUMMARY_VIEW');

  const [statusFilter, setStatusFilter] = useState<FilterStatus>('ALL');
  const [subTab, setSubTab] = useState<'requests' | 'history'>('requests');
  const [busyId, setBusyId] = useState<string | null>(null);

  const {
    data: refundData,
    isFetching: loading,
    error: queryError,
    refetch,
  } = useGetAdminRefundRequestsQuery({ status: statusFilter });

  const items = refundData?.refundRequests ?? [];
  const error =
    queryError && 'message' in queryError
      ? queryError.message
      : queryError
        ? 'Failed to load refund requests'
        : null;

  const [createRefund, { isLoading: creating }] = useCreateRefundRequestMutation();
  const [approveRefund] = useApproveRefundRequestMutation();
  const [rejectRefund] = useRejectRefundRequestMutation();
  const [completeRefund] = useCompleteRefundRequestMutation();

  // New refund request modal/form state
  const [showCreate, setShowCreate] = useState(false);
  const [merchOrderId, setMerchOrderId] = useState('');
  const [seatsText, setSeatsText] = useState('');
  const [reason, setReason] = useState('');

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    try {
      const seatNumbers = seatsText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      await createRefund({
        merchOrderId: merchOrderId.trim(),
        seatNumbers: seatNumbers.length > 0 ? seatNumbers : undefined,
        reason: reason.trim(),
      }).unwrap();
      setMerchOrderId('');
      setSeatsText('');
      setReason('');
      setShowCreate(false);
      toast.success('Refund request submitted for Finance Officer / CEO / System Admin review.');
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : err instanceof Error
            ? err.message
            : 'Failed to submit refund request',
      );
    }
  }

  async function handleApprove(item: AdminRefundRequestItem) {
    const note = window.prompt(
      `Approve refund of ${formatEtb(item.grossAmount)} ETB for order ${item.merchOrderId}? Driver net (${formatEtb(item.driverNetReversal)} ETB) and campaign entries will be reversed. Optional review note:`,
      'Verified fare refund',
    );
    if (note === null) return;

    setBusyId(item.id);
    try {
      await approveRefund({
        id: item.id,
        reviewNote: note.trim() || undefined,
      }).unwrap();
      toast.success(
        `Refund request ${item.merchOrderId} approved and accounting reversed. Send manual payout to passenger and record the transfer reference to complete.`,
      );
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Approval failed',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(item: AdminRefundRequestItem) {
    const note = window.prompt(
      `Rejection reason for order ${item.merchOrderId} (min 3 chars):`,
    );
    if (note === null) return;
    if (note.trim().length < 3) {
      toast.warning('Enter a rejection note of at least 3 characters.');
      return;
    }

    setBusyId(item.id);
    try {
      await rejectRefund({ id: item.id, reviewNote: note.trim() }).unwrap();
      toast.info(`Refund request ${item.merchOrderId} rejected.`);
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Rejection failed',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleComplete(item: AdminRefundRequestItem) {
    const ref = window.prompt(
      `Enter verified manual transfer reference after sending ${formatEtb(item.grossAmount)} ETB back to passenger:`,
    );
    if (ref === null) return;
    if (ref.trim().length < 3) {
      toast.warning(
        'A valid transfer reference (min 3 characters) is required to complete a refund.',
      );
      return;
    }

    setBusyId(item.id);
    try {
      await completeRefund({
        id: item.id,
        transferReference: ref.trim(),
      }).unwrap();
      toast.success(
        `Refund ${item.merchOrderId} marked COMPLETED (Ref: ${ref.trim()}).`,
      );
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Completion failed',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Refund Requests &amp; Manual Settlement
          </h1>
          <p className="text-sm text-slate-500">
            Two-step refund control: Operational or Finance Officer submits request; another Finance Officer, CEO, or System Admin approves accounting reversal; Finance marks COMPLETED with a manual transfer reference.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setSubTab('requests')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                subTab === 'requests'
                  ? 'bg-[#0B2239] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {lang === 'am' ? 'የተመላሽ ጥያቄዎች' : 'Refund Requests'}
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
          {canRequest && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FDB82B] px-3.5 py-2 text-xs font-extrabold text-[#2B1D00] shadow-xs hover:bg-[#f0aa1e]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Refund Request</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {subTab === 'history' ? (
        <RefundsHistorySection lang={lang} />
      ) : (
        <>
      {error && items.length === 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <span>{error}</span>
        </div>
      )}

      {showCreate && canRequest && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs"
        >
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <RotateCcw className="h-4 w-4 text-amber-600" />
            <span>Submit Passenger Refund Request</span>
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Payment Order Ref (merchOrderId) *
              </label>
              <input
                required
                value={merchOrderId}
                onChange={(e) => setMerchOrderId(e.target.value)}
                placeholder="e.g. AP179..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Seat #s for Partial (optional)
              </label>
              <input
                value={seatsText}
                onChange={(e) => setSeatsText(e.target.value)}
                placeholder="e.g. 2,3 or blank = full"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Reason *
              </label>
              <input
                required
                minLength={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Duplicate charge / cancelled trip..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-[#0B2239] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {creating ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs w-fit">
        {(['ALL', 'PENDING', 'APPROVED', 'COMPLETED', 'REJECTED'] as const).map(
          (s) => (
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
              {s === 'ALL' ? 'All' : s}
            </button>
          ),
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3.5">Order &amp; Parties</th>
                <th className="px-4 py-3.5">Reversal Breakdown</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Audit Trail</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    Loading refund requests...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    No refund requests found
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isOwnRequest =
                    Boolean(admin.id) && item.requestedById === admin.id;
                  const isBusy = busyId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-mono font-bold text-slate-900">
                          {item.merchOrderId}
                        </div>
                        {item.seatNumbers.length > 0 && (
                          <div className="text-[11px] font-semibold text-amber-700">
                            Seats: {item.seatNumbers.join(', ')}
                          </div>
                        )}
                        <div className="mt-1 text-slate-600">
                          Driver: <strong>{item.driver?.fullName ?? '—'}</strong> (
                          {item.driver?.phone || '—'})
                        </div>
                        {item.passenger && (
                          <div className="text-slate-500">
                            Passenger: {item.passenger.fullName} (
                            {item.passenger.phone || '—'})
                          </div>
                        )}
                        <div className="mt-1 text-slate-500 italic">
                          “{item.reason}”
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-bold text-rose-700">
                          Gross: {formatEtb(item.grossAmount)} Birr
                        </div>
                        {canViewFinance && (
                          <>
                            <div className="text-slate-600">
                              Driver Net: -{formatEtb(item.driverNetReversal)} Birr
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Comm: -{formatEtb(item.commissionReversal)} (AP{' '}
                              {formatEtb(item.addispayShareReversal)} · TP{' '}
                              {formatEtb(item.tarifpayShareReversal)})
                            </div>
                          </>
                        )}
                        {item.driverBalanceShortfall > 0 && (
                          <div className="mt-1 inline-block rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                            Withdrawn Shortfall: {formatEtb(item.driverBalanceShortfall)} Birr
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : item.status === 'APPROVED'
                                ? 'bg-sky-50 text-sky-700'
                                : item.status === 'REJECTED'
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {item.status}
                        </span>
                        {item.transferReference && (
                          <div className="mt-1 font-mono text-[11px] text-emerald-700">
                            Ref: {item.transferReference}
                          </div>
                        )}
                        {item.reviewNote && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Note: {item.reviewNote}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-[11px] text-slate-500">
                        <div>
                          Requested by{' '}
                          <strong>{item.requestedBy?.fullName ?? item.requestedById}</strong>
                        </div>
                        <div>{formatAddisDate(item.createdAt, lang)}</div>
                        {item.reviewedBy && (
                          <div className="mt-1">
                            Reviewed by <strong>{item.reviewedBy.fullName}</strong>
                          </div>
                        )}
                        {item.completedBy && (
                          <div className="mt-1">
                            Settled by <strong>{item.completedBy.fullName}</strong>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right text-xs">
                        {item.status === 'PENDING' && canApprove && !isOwnRequest && (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApprove(item)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              Approve &amp; Reverse
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReject(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                        {item.status === 'PENDING' && isOwnRequest && (
                          <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                            Awaiting 2nd Reviewer
                          </span>
                        )}
                        {item.status === 'APPROVED' && canApprove && !isOwnRequest && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleComplete(item)}
                            className="rounded-lg bg-[#0B2239] px-3 py-1.5 font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                          >
                            Record Manual Transfer Ref
                          </button>
                        )}
                        {item.status === 'APPROVED' && isOwnRequest && (
                          <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                            Awaiting 2nd Staff Payout
                          </span>
                        )}
                        {(item.status === 'COMPLETED' ||
                          item.status === 'REJECTED') && (
                          <span className="text-[11px] font-semibold text-slate-400">
                            Finalized
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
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
