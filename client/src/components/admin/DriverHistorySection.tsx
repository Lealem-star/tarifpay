import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetDriversHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface DriverHistorySectionProps {
  driverId?: string;
  lang?: Lang;
}

type EventTypeFilter =
  | 'ALL'
  | 'REGISTRATION'
  | 'VERIFICATION'
  | 'SUSPENSION'
  | 'PAYOUT'
  | 'PROFILE';

export function DriverHistorySection({
  driverId,
  lang = 'en',
}: DriverHistorySectionProps) {
  const isAm = lang === 'am';
  const [eventType, setEventType] = useState<EventTypeFilter>('ALL');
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
  } = useGetDriversHistoryQuery({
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
          ? 'የአሽከርካሪዎች ታሪክን መጫን አልተቻለም።'
          : 'Failed to load drivers history.'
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

  const lifecycle = data?.lifecycle ?? [];

  const lifecycleCard = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {isAm
              ? 'የአሽከርካሪ ምዝገባ፣ ማረጋገጫ እና የክፍያ መለያ ሁኔታ'
              : 'Driver Registration, Verification & Payout Summary'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'ምዝገባ፣ ማረጋገጫ፣ እገዳ እና የተሸፈነ የክፍያ መለያ ታሪክ (ያልተመዘገቡ ቀናት "አልተመዘገበም" ይባላሉ)'
              : 'Registration, verification status, suspension, and masked payout account ("Not recorded" if prior logs were not captured)'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {lifecycle.length} {isAm ? 'አሽከርካሪዎች' : 'drivers'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'አሽከርካሪ' : 'Driver'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ተሽከርካሪ' : 'Vehicle'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የተመዘገበበት ቀን' : 'Registered'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ማረጋገጫ / ሁኔታ' : 'Verification / Status'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የክፍያ መለያ' : 'Payout Account'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lifecycle.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  {isAm
                    ? 'ምንም የአሽከርካሪ መዝገብ አልተገኘም።'
                    : 'No driver records match the selected filters.'}
                </td>
              </tr>
            ) : (
              lifecycle.map((d) => (
                <tr key={d.driverId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">
                      {d.fullName}{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        #{d.driverCode}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {d.maskedPhone}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    <div>{d.carModel}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {d.plateNumber}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    {formatEthiopianDateTime(d.registeredAt, lang)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        d.verifiedStatus === 'VERIFIED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : d.verifiedStatus === 'SUSPENDED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {d.verifiedStatus === 'VERIFIED'
                        ? isAm
                          ? 'የተረጋገጠ'
                          : 'Verified'
                        : d.verifiedStatus === 'SUSPENDED'
                          ? isAm
                            ? 'ታግዷል'
                            : 'Suspended'
                          : isAm
                            ? 'በመጠባበቅ ላይ'
                            : 'Pending'}
                    </span>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {d.verifiedAt
                        ? `${formatEthiopianDateTime(d.verifiedAt, lang)} · ${d.verifiedByName}`
                        : d.verifiedStatus === 'VERIFIED'
                          ? isAm
                            ? 'ቀን / አረጋጋጭ፡ አልተመዘገበም'
                            : 'Date/verifier: Not recorded'
                          : '—'}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    {d.maskedPayoutAccount ? (
                      <>
                        <div className="font-mono text-[11px] font-semibold text-slate-800">
                          {d.payoutAccountType ? `${d.payoutAccountType} · ` : ''}
                          {d.maskedPayoutAccount}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {d.payoutUpdatedAt
                            ? formatEthiopianDateTime(d.payoutUpdatedAt, lang)
                            : isAm
                              ? 'አልተመዘገበም'
                              : 'Not recorded'}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">
                        {isAm ? 'አልተቀመጠም' : 'Not configured'}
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
  );

  return (
    <HistoryPanel
      lang={lang}
      title={
        driverId
          ? isAm
            ? 'የአሽከርካሪው ታሪክ'
            : 'Driver Account History'
          : isAm
            ? 'የአሽከርካሪዎች ታሪክ'
            : 'Drivers & Verification History'
      }
      subtitle={
        isAm
          ? 'ምዝገባ፣ ማረጋገጫ፣ እገዳ፣ መልሶ ማስጀመር እና የክፍያ መለያ ለውጦች'
          : 'Registrations, verifications, suspensions, reactivations, and masked payout account changes.'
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
      topSummary={lifecycleCard}
      extraFilter={
        <select
          value={eventType}
          onChange={(e) => {
            setEventType(e.target.value as EventTypeFilter);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'የክስተት ዓይነት' : 'Filter by event type'}
        >
          <option value="ALL">{isAm ? 'ሁሉም ክስተቶች' : 'All Events'}</option>
          <option value="REGISTRATION">{isAm ? 'ምዝገባ' : 'Registration'}</option>
          <option value="VERIFICATION">{isAm ? 'ማረጋገጫ' : 'Verification'}</option>
          <option value="SUSPENSION">{isAm ? 'እገዳ / መልሶ ማንሳት' : 'Suspension & Reactivation'}</option>
          <option value="PAYOUT">{isAm ? 'የክፍያ መለያ' : 'Payout Account'}</option>
          <option value="PROFILE">{isAm ? 'ተሽከርካሪ እና መገለጫ' : 'Vehicle & Profile'}</option>
        </select>
      }
    />
  );
}
