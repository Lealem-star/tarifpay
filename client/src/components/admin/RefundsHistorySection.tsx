import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetRefundsHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface RefundsHistorySectionProps {
  lang?: Lang;
}

type RefundStatusFilter =
  | 'ALL'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED';

export function RefundsHistorySection({
  lang = 'en',
}: RefundsHistorySectionProps) {
  const isAm = lang === 'am';
  const [statusFilter, setStatusFilter] = useState<RefundStatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [person, setPerson] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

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
  } = useGetRefundsHistoryQuery({
    status: statusFilter,
    search: debouncedSearch,
    person,
    from: fromDate,
    to: toDate,
    page,
    pageSize,
  });

  const error =
    queryError && 'message' in queryError && queryError.message
      ? queryError.message
      : queryError
        ? isAm
          ? 'የተመላሽ ታሪክን መጫን አልተቻለም።'
          : 'Failed to load refunds history.'
        : null;

  function resetFilters() {
    setStatusFilter('ALL');
    setSearch('');
    setDebouncedSearch('');
    setPerson('ALL');
    setFromDate('');
    setToDate('');
    setPage(1);
  }

  const rows = data?.refunds ?? [];

  const summaryCard = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {isAm
              ? 'የተመላሽ ጥያቄዎች ማጠቃለያ'
              : 'Refund Requests Lifecycle Summary'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'ያቀረበው፣ የገመገመው እና ያጠናቀቀው ባለሙያ ከዝውውር ማጣቀሻ ጋር'
              : 'Submitted, approved or rejected, and manual settlement transfer references'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {rows.length} {isAm ? 'ጥያቄዎች' : 'requests'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'ትዕዛዝ / መጠን' : 'Order & Amount'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ሹፌር / ተሳፋሪ' : 'Driver / Passenger'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ሁኔታ' : 'Status'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ያቀረበው' : 'Requested By'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የገመገመው' : 'Reviewed By'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ያጠናቀቀው' : 'Completed By'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {isAm
                    ? 'ምንም የተመላሽ መዝገብ አልተገኘም።'
                    : 'No refund requests match the selected filters.'}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.refundId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <div className="font-mono font-bold text-slate-900">
                      {r.merchOrderId}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-700">
                      {r.grossAmount}
                    </div>
                    <div className="max-w-[200px] truncate text-[11px] text-slate-500">
                      {r.reason}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    <div className="font-semibold text-slate-900">
                      {r.driverName} (#{r.driverCode})
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {r.maskedDriverPhone}
                    </div>
                    {r.passengerName && (
                      <div className="text-[11px] text-slate-500">
                        {r.passengerName}
                        {r.maskedPassengerPhone ? ` · ${r.maskedPassengerPhone}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        r.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : r.status === 'APPROVED'
                            ? 'bg-sky-100 text-sky-700'
                            : r.status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    <div className="font-semibold text-slate-900">
                      {r.requestedByName === 'Not recorded' && isAm
                        ? 'አልተመዘገበም'
                        : r.requestedByName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatEthiopianDateTime(r.requestedAt, lang)}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {r.reviewedAt ? (
                      <>
                        <div className="font-semibold text-slate-900">
                          {r.reviewedByName === 'Not recorded' && isAm
                            ? 'አልተመዘገበም'
                            : r.reviewedByName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatEthiopianDateTime(r.reviewedAt, lang)}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {r.completedAt ? (
                      <>
                        <div className="font-semibold text-slate-900">
                          {r.completedByName === 'Not recorded' && isAm
                            ? 'አልተመዘገበም'
                            : r.completedByName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatEthiopianDateTime(r.completedAt, lang)}
                          {r.transferReference ? ` · ${r.transferReference}` : ''}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <HistoryPanel
      lang={lang}
      title={isAm ? 'የተመላሽ ጥያቄዎች ታሪክ' : 'Refunds Status History'}
      subtitle={
        isAm
          ? 'የተመላሽ ጥያቄ አቀራረብ፣ ማጽደቅ፣ ውድቅ ማድረግ እና የማጠናቀቂያ ዝውውር ታሪክ'
          : 'Every refund status transition (Pending -> Approved / Rejected -> Completed).'
      }
      items={data?.items ?? []}
      people={data?.people ?? []}
      total={data?.total ?? 0}
      page={data?.page ?? page}
      pageSize={data?.pageSize ?? pageSize}
      totalPages={data?.totalPages ?? 1}
      loading={loading}
      error={error}
      search={search}
      onSearchChange={setSearch}
      person={person}
      onPersonChange={(val) => {
        setPerson(val);
        setPage(1);
      }}
      fromDate={fromDate}
      toDate={toDate}
      onFromDateChange={(val) => {
        setFromDate(val);
        setPage(1);
      }}
      onToDateChange={(val) => {
        setToDate(val);
        setPage(1);
      }}
      onPageChange={setPage}
      onResetFilters={resetFilters}
      onRefresh={() => void refetch()}
      topSummary={summaryCard}
      extraFilter={
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as RefundStatusFilter);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'በሁኔታ ማጣሪያ' : 'Filter by refund status'}
        >
          <option value="ALL">{isAm ? 'ሁሉም ሁኔታዎች' : 'All Statuses'}</option>
          <option value="PENDING">{isAm ? 'በመጠባበቅ ላይ' : 'Pending Review'}</option>
          <option value="APPROVED">{isAm ? 'ጸድቋል' : 'Approved'}</option>
          <option value="REJECTED">{isAm ? 'ውድቅ ተደርጓል' : 'Rejected'}</option>
          <option value="COMPLETED">{isAm ? 'ተጠናቋል' : 'Completed'}</option>
        </select>
      }
    />
  );
}
