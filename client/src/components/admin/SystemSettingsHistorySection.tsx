import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetSystemSettingsHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface SystemSettingsHistorySectionProps {
  lang?: Lang;
}

type CategoryFilter = 'ALL' | 'MAINTENANCE' | 'SECURITY' | 'GENERAL';

export function SystemSettingsHistorySection({
  lang = 'en',
}: SystemSettingsHistorySectionProps) {
  const isAm = lang === 'am';
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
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
  } = useGetSystemSettingsHistoryQuery({
    category: categoryFilter,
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
          ? 'የስርዓት ቅንብር ታሪክን መጫን አልተቻለም።'
          : 'Failed to load system settings history.'
        : null;

  function resetFilters() {
    setCategoryFilter('ALL');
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
              ? 'የጥገና እና የደህንነት ቅንብር ጊዜያት'
              : 'Maintenance, Security & General Config Periods'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'የስርዓት ጥገና ሁኔታ፣ የMFA ደህንነት ፖሊሲ እና መሰረታዊ ቅንብሮች የነገሡበት ጊዜ'
              : 'Effective period each system configuration state applied ("Not recorded" if prior values were not logged)'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {periods.length} {isAm ? 'መዝገቦች' : 'periods'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'ጥገና' : 'Maintenance'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የሰራተኛ MFA' : 'Staff MFA'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ደህንነት (ርዝመት / ሙከራ / ቆይታ)' : 'Security Policy'}</th>
              <th className="px-4 py-2.5">{isAm ? 'መሰረታዊ' : 'General'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ተፈጻሚ ከ' : 'Applied From'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ተፈጻሚ እስከ' : 'Applied Until'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ያሻሻለው' : 'Changed By'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {periods.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  {isAm
                    ? 'ምንም የስርዓት ቅንብር ጊዜ አልተገኘም።'
                    : 'No system configuration periods recorded yet.'}
                </td>
              </tr>
            ) : (
              periods.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {p.maintenanceMode === null ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                        {isAm ? 'አልተመዘገበም' : 'Not recorded'}
                      </span>
                    ) : p.maintenanceMode ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        {isAm ? 'በርቷል' : 'Enabled'}
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        {isAm ? 'ጠፍቷል' : 'Normal'}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {p.requireMfaForStaff === null ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                        {isAm ? 'አልተመዘገበም' : 'Not recorded'}
                      </span>
                    ) : p.requireMfaForStaff ? (
                      <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                        {isAm ? 'ግዴታ' : 'Required'}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        {isAm ? 'አማራጭ' : 'Optional'}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-700">
                    {p.minPasswordLength === 'Not recorded' && isAm ? 'አልተመዘገበም' : p.minPasswordLength}
                    {' / '}
                    {p.maxFailedLoginAttempts === 'Not recorded' && isAm ? 'አልተመዘገበም' : p.maxFailedLoginAttempts}
                    {' / '}
                    {p.sessionTimeoutMinutes === 'Not recorded' && isAm ? 'አልተመዘገበም' : p.sessionTimeoutMinutes}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    <div className="font-semibold text-slate-900">
                      {p.appName === 'Not recorded' && isAm ? 'አልተመዘገበም' : p.appName}
                      {' · '}
                      <span className="font-normal text-slate-500">
                        {p.defaultLanguage === 'Not recorded' && isAm ? 'አልተመዘገበም' : p.defaultLanguage}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.supportEmail === 'Not recorded' && isAm ? 'አልተመዘገበም' : p.supportEmail}
                    </div>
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
                  <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-900">
                    {p.changedByName === 'Not recorded' && isAm
                      ? 'አልተመዘገበም'
                      : p.changedByName}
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
      title={isAm ? 'የስርዓት ቅንብር ታሪክ' : 'System Settings History'}
      subtitle={
        isAm
          ? 'የጥገና ሁኔታ፣ የደህንነት ፖሊሲ እና መሰረታዊ የስርዓት ቅንብሮች ለውጦች (የገንዘብ መረጃ የለም)'
          : 'Maintenance mode, security policy, and general configuration changes (read-only, no money values).'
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
      topSummary={periodsCard}
      extraFilter={
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value as CategoryFilter);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'በምድብ ማጣሪያ' : 'Filter by category'}
        >
          <option value="ALL">{isAm ? 'ሁሉም ቅንብሮች' : 'All Categories'}</option>
          <option value="MAINTENANCE">{isAm ? 'የጥገና ሁኔታ' : 'Maintenance Mode'}</option>
          <option value="SECURITY">{isAm ? 'ደህንነት' : 'Security Policy'}</option>
          <option value="GENERAL">{isAm ? 'መሰረታዊ' : 'General Settings'}</option>
        </select>
      }
    />
  );
}
