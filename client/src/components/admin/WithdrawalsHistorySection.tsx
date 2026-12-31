import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetWithdrawalsHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface WithdrawalsHistorySectionProps {
  driverId?: string;
  lang?: Lang;
}

type WithdrawalStatusFilter =
  | 'ALL'
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED';

export function WithdrawalsHistorySection({
  driverId,
  lang = 'en',
}: WithdrawalsHistorySectionProps) {
  const isAm = lang === 'am';
  const [statusFilter, setStatusFilter] =
    useState<WithdrawalStatusFilter>('ALL');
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
  } = useGetWithdrawalsHistoryQuery({
    driverId,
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
          ? 'የወጪ ጥያቄ ታሪክን መጫን አልተቻለም።'
          : 'Failed to load withdrawals history.'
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

  const rows = data?.withdrawals ?? [];

  const summaryCard = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {isAm
              ? 'የሹፌሮች ገንዘብ ማውጣት ማጠቃለያ'
              : 'Driver Withdrawal Requests Summary'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'እያንዳንዱ የወጪ ጥያቄ፣ የተሸፈነ መለያ እና የሁኔታ ለውጥ'
              : 'All withdrawal requests, masked payout destinations, and settlement status transitions'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {rows.length} {isAm ? 'ጥያቄዎች' : 'withdrawals'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'አሽከርካሪ' : 'Driver'}</th>
              <th className="px-4 py-2.5">{isAm ? 'መጠን' : 'Amount'}</th>
              <th className="px-4 py-2.5">{isAm ? 'መለያ / ማጣቀሻ' : 'Masked Payout / Ref'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ሁኔታ' : 'Status'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የተጠየቀበት ቀን' : 'Requested'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የተሻሻለበት ቀን' : 'Last Updated'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {isAm
                    ? 'ምንም የወጪ መዝገብ አልተገኘም።'
                    : 'No withdrawals match the selected filters.'}
                </td>
              </tr>
            ) : (
              rows.map((w) => (
                <tr key={w.transactionId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">
                      {w.driverName}{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        #{w.driverCode}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {w.maskedPhone}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-bold text-slate-900">
                    {w.amount}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">
                    {w.maskedPayoutAccount ?? '—'}
                    {w.failureReason && (
                      <div className="font-sans text-[11px] text-rose-600">
                        {w.failureReason}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        w.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : w.status === 'FAILED'
                            ? 'bg-rose-100 text-rose-700'
                            : w.status === 'PROCESSING'
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {w.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    {formatEthiopianDateTime(w.requestedAt, lang)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    {formatEthiopianDateTime(w.updatedAt, lang)}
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
      title={isAm ? 'የወጪ ጥያቄዎች ታሪክ' : 'Withdrawals Status History'}
      subtitle={
        isAm
          ? 'የገንዘብ ማውጣት ጥያቄዎች፣ የሂደት ለውጦች፣ የክፍያ ማረጋገጫዎች እና የተመላሽ ቀሪ ሂሳብ'
          : 'Every withdrawal request and status transition (Pending -> Processing -> Completed / Failed).'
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
            setStatusFilter(e.target.value as WithdrawalStatusFilter);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'በሁኔታ ማጣሪያ' : 'Filter by withdrawal status'}
        >
          <option value="ALL">{isAm ? 'ሁሉም ሁኔታዎች' : 'All Statuses'}</option>
          <option value="PENDING">{isAm ? 'በመጠባበቅ ላይ' : 'Pending'}</option>
          <option value="PROCESSING">{isAm ? 'በሂደት ላይ' : 'Processing'}</option>
          <option value="COMPLETED">{isAm ? 'ተጠናቋል' : 'Completed'}</option>
          <option value="FAILED">{isAm ? 'ውድቅ / አልተሳካም' : 'Failed'}</option>
        </select>
      }
    />
  );
}
