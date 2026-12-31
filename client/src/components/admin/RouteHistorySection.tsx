import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetRoutesHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface RouteHistorySectionProps {
  driverId?: string;
  lang?: Lang;
}

type RouteEventFilter =
  | 'ALL'
  | 'FARE'
  | 'CREATED'
  | 'SWAPPED'
  | 'ACTIVATED'
  | 'DELETED';

export function RouteHistorySection({
  driverId,
  lang = 'en',
}: RouteHistorySectionProps) {
  const isAm = lang === 'am';
  const [eventType, setEventType] = useState<RouteEventFilter>('ALL');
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
  } = useGetRoutesHistoryQuery({
    driverId,
    eventType,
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
          ? 'የመስመሮች እና የታሪፍ ታሪክን መጫን አልተቻለም።'
          : 'Failed to load routes & fares history.'
        : null;

  function resetFilters() {
    setEventType('ALL');
    setSearch('');
    setDebouncedSearch('');
    setPerson('ALL');
    setFromDate('');
    setToDate('');
    setPage(1);
  }

  const routeRows = data?.routes ?? [];

  const routesSummaryCard = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {isAm
              ? 'የመስመሮች እና የታሪፍ ንጽጽር (ቀዳሚ እና አሁን ያለ)'
              : 'Routes & Fare History (Previous -> Current)'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'የእያንዳንዱ መስመር ቀዳሚ እና አሁን ያለ ታሪፍ ("አልተመዘገበም" ከሆነ ታሪፍ ለውጥ አልነበረም)'
              : 'Current fare vs last recorded previous fare per route ("Not recorded" if no prior change exists)'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {routeRows.length} {isAm ? 'መስመሮች' : 'routes'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'መስመር' : 'Route'}</th>
              {!driverId && (
                <th className="px-4 py-2.5">{isAm ? 'አሽከርካሪ' : 'Driver'}</th>
              )}
              <th className="px-4 py-2.5">{isAm ? 'ቀዳሚ ታሪፍ' : 'Previous Fare'}</th>
              <th className="px-4 py-2.5">{isAm ? 'አሁን ያለ ታሪፍ' : 'Current Fare'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ሁኔታ' : 'Status'}</th>
              <th className="px-4 py-2.5">{isAm ? 'መጨረሻ የተሻሻለበት' : 'Last Fare Update'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {routeRows.length === 0 ? (
              <tr>
                <td
                  colSpan={driverId ? 5 : 6}
                  className="px-4 py-8 text-center text-slate-400"
                >
                  {isAm
                    ? 'ምንም የመስመር መዝገብ አልተገኘም።'
                    : 'No routes match the selected filters.'}
                </td>
              </tr>
            ) : (
              routeRows.map((r) => (
                <tr key={r.routeId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    {r.fromName} → {r.toName}
                  </td>
                  {!driverId && (
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">
                        {r.driverName}{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          #{r.driverCode}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {r.plateNumber}
                      </div>
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                    {r.previousFare === 'Not recorded' && isAm
                      ? 'አልተመዘገበም'
                      : r.previousFare}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-bold text-slate-900">
                    {r.currentFare}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {r.isActive ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        {isAm ? 'ንቁ መስመር' : 'Active'}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {isAm ? 'ተጨማሪ' : 'Standby'}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    {r.lastFareChangedAt
                      ? formatEthiopianDateTime(r.lastFareChangedAt, lang)
                      : `${isAm ? 'የተፈጠረበት፡ ' : 'Created: '}${formatEthiopianDateTime(r.createdAt, lang)}`}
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
      title={isAm ? 'የመስመሮች እና የታሪፍ ታሪክ' : 'Routes & Fares History'}
      subtitle={
        isAm
          ? 'የታሪፍ ለውጦች (ቀዳሚ → አዲስ ታሪፍ)፣ አዲስ መስመሮች፣ አቅጣጫ መቀየር እና የተሰረዙ መስመሮች'
          : 'Old fare to new fare changes, route creation, direction swaps, activation, and deletions.'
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
      topSummary={routesSummaryCard}
      extraFilter={
        <select
          value={eventType}
          onChange={(e) => {
            setEventType(e.target.value as RouteEventFilter);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'የክስተት ዓይነት' : 'Filter by route event'}
        >
          <option value="ALL">{isAm ? 'ሁሉም ክስተቶች' : 'All Route Events'}</option>
          <option value="FARE">{isAm ? 'የታሪፍ ለውጦች' : 'Fare Changes'}</option>
          <option value="CREATED">{isAm ? 'መስመር ፈጠራ' : 'Route Created'}</option>
          <option value="SWAPPED">{isAm ? 'አቅጣጫ መቀየር' : 'Route Swapped'}</option>
          <option value="ACTIVATED">{isAm ? 'ንቁ መስመር' : 'Route Activated'}</option>
          <option value="DELETED">{isAm ? 'የተሰረዘ መስመር' : 'Route Deleted'}</option>
        </select>
      }
    />
  );
}
