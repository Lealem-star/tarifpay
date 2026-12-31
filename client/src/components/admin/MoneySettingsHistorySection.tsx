import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetMoneySettingsHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface MoneySettingsHistorySectionProps {
  lang?: Lang;
}

export function MoneySettingsHistorySection({
  lang = 'en',
}: MoneySettingsHistorySectionProps) {
  const isAm = lang === 'am';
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
  } = useGetMoneySettingsHistoryQuery({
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
          ? 'የገንዘብ ቅንብር ታሪክን መጫን አልተቻለም።'
          : 'Failed to load money settings history.'
        : null;

  function resetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setPerson('ALL');
    setFromDate('');
    setToDate('');
    setPage(1);
  }

  const periods = data?.periods ?? [];

  const periodsCard = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {isAm
              ? 'የኮሚሽን እና የገንዘብ ማውጫ ፖሊሲ ጊዜያት'
              : 'Commission & Withdrawal Policy Periods'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'እያንዳንዱ የኮሚሽን መጠን እና የገንዘብ ማውጫ ደንብ የነገሠበት ጊዜ'
              : 'Effective period each commission rate and withdrawal limit applied ("Not recorded" if prior values were not logged)'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {periods.length} {isAm ? 'መዝገቦች' : 'periods'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'ኮሚሽን' : 'Commission'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ገንዘብ ማውጣት' : 'Withdrawals'}</th>
              <th className="px-4 py-2.5">
                {isAm ? 'ገደቦች (ዝቅተኛ / ከፍተኛ / ዕለታዊ)' : 'Limits (Min / Max / Daily)'}
              </th>
              <th className="px-4 py-2.5">{isAm ? 'ተፈጻሚ ከ' : 'Applied From'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ተፈጻሚ እስከ' : 'Applied Until'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ያሻሻለው እና ምክንያት' : 'Changed By & Reason'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {periods.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {isAm
                    ? 'ምንም የገንዘብ ቅንብር ጊዜ አልተገኘም።'
                    : 'No money configuration periods recorded yet.'}
                </td>
              </tr>
            ) : (
              periods.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-2.5 font-bold text-slate-900">
                    {p.commissionPercent === 'Not recorded' && isAm
                      ? 'አልተመዘገበም'
                      : p.commissionPercent}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {p.withdrawalsEnabled === null ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                        {isAm ? 'አልተመዘገበም' : 'Not recorded'}
                      </span>
                    ) : p.withdrawalsEnabled ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        {isAm ? 'ተፈቅዷል' : 'Enabled'}
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        {isAm ? 'ታግዷል' : 'Paused'}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    <span className="font-mono text-[11px]">
                      {p.minWithdrawalBirr === 'Not recorded' && isAm
                        ? 'አልተመዘገበም'
                        : p.minWithdrawalBirr}{' '}
                      /{' '}
                      {p.maxWithdrawalBirr === 'Not recorded' && isAm
                        ? 'አልተመዘገበም'
                        : p.maxWithdrawalBirr}{' '}
                      /{' '}
                      {p.dailyWithdrawalLimitBirr === 'Not recorded' && isAm
                        ? 'አልተመዘገበም'
                        : p.dailyWithdrawalLimitBirr}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    {p.appliedFrom
                      ? formatEthiopianDateTime(p.appliedFrom, lang)
                      : isAm
                        ? 'አልተመዘገበም'
                        : 'Not recorded'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {p.appliedUntil ? (
                      <span className="text-slate-700">
                        {formatEthiopianDateTime(p.appliedUntil, lang)}
                      </span>
                    ) : p.isCurrent ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        {isAm ? 'አሁን ያለ' : 'Current'}
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        {isAm ? 'አልተመዘገበም' : 'Not recorded'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">
                      {p.changedByName === 'Not recorded' && isAm
                        ? 'አልተመዘገበም'
                        : p.changedByName}
                    </div>
                    {p.reason && (
                      <div className="text-[11px] text-slate-500">
                        {isAm ? `ምክንያት፡ ${p.reason}` : `Reason: ${p.reason}`}
                      </div>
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
      title={isAm ? 'የገንዘብ ቅንብር ታሪክ' : 'Money Settings History'}
      subtitle={
        isAm
          ? 'የኮሚሽን መጠን ለውጦች፣ የገንዘብ ማውጣት ሁኔታ እና የገደብ ማሻሻያዎች ከተፈጻሚነት ጊዜ ጋር።'
          : 'Commission rate changes, driver withdrawal status, and withdrawal limit updates with effective periods.'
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
      onRefresh={() => void refetch()}
      onResetFilters={resetFilters}
      topSummary={periodsCard}
    />
  );
}
