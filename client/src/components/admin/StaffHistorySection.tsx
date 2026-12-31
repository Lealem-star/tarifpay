import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetStaffHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang, StaffRole } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface StaffHistorySectionProps {
  lang?: Lang;
}

const ROLE_BADGE_COLORS: Record<StaffRole, string> = {
  SUPER_ADMIN: 'bg-amber-100 text-amber-900',
  CEO: 'bg-purple-100 text-purple-800',
  OPERATIONS: 'bg-sky-100 text-sky-800',
  FINANCE: 'bg-emerald-100 text-emerald-800',
};

export function StaffHistorySection({ lang = 'en' }: StaffHistorySectionProps) {
  const isAm = lang === 'am';
  const [roleFilter, setRoleFilter] = useState<'ALL' | StaffRole>('ALL');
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
  } = useGetStaffHistoryQuery({
    role: roleFilter,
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
          ? 'የሰራተኞች ታሪክን መጫን አልተቻለም።'
          : 'Failed to load staff history.'
        : null;

  function resetFilters() {
    setRoleFilter('ALL');
    setSearch('');
    setDebouncedSearch('');
    setPerson('ALL');
    setFromDate('');
    setToDate('');
    setPage(1);
  }

  const holders = data?.roleHolders ?? [];

  const roleHoldersCard = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {isAm ? 'የሚና ባለቤቶች እና የቆይታ ጊዜ' : 'Role Holders & Tenure'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'እያንዳንዱ ሚና መቼ እንደተጀመረ እና መቼ እንዳበቃ (ያልተመዘገቡ ቀናት "አልተመዘገበም" ተብለው ይታያሉ)'
              : 'Who held each staff role with start and end dates ("Not recorded" if historical dates were not captured)'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {holders.length} {isAm ? 'መዝገቦች' : 'records'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'ሚና' : 'Role'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ባለቤት' : 'Holder'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የተጀመረበት ቀን' : 'Started'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ያበቃበት ቀን' : 'Ended'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ሁኔታ' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {holders.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  {isAm
                    ? 'ምንም የሰራተኛ ሚና መዝገብ አልተገኘም።'
                    : 'No role holder records match the selected filters.'}
                </td>
              </tr>
            ) : (
              holders.map((h) => (
                <tr key={h.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        ROLE_BADGE_COLORS[h.role]
                      }`}
                    >
                      {isAm ? h.roleLabelAm : h.roleLabelEn}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">
                      {h.fullName === 'Not recorded' && isAm
                        ? 'አልተመዘገበም'
                        : h.fullName}
                    </div>
                    {h.maskedPhone && (
                      <div className="font-mono text-[11px] text-slate-500">
                        {h.maskedPhone}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500">
                      {isAm ? h.sourceNoteAm : h.sourceNoteEn}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    {h.startedAt && h.startedAtRecorded
                      ? formatEthiopianDateTime(h.startedAt, lang)
                      : isAm
                        ? 'አልተመዘገበም'
                        : 'Not recorded'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                    {h.endedAt
                      ? formatEthiopianDateTime(h.endedAt, lang)
                      : h.status === 'CURRENT'
                        ? isAm
                          ? 'አሁን ያለ'
                          : 'Current'
                        : isAm
                          ? 'አልተመዘገበም'
                          : 'Not recorded'}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        h.status === 'CURRENT'
                          ? 'bg-emerald-100 text-emerald-700'
                          : h.status === 'DEACTIVATED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {h.status === 'CURRENT'
                        ? isAm
                          ? 'አሁን በሥራ ላይ'
                          : 'Current'
                        : h.status === 'DEACTIVATED'
                          ? isAm
                            ? 'ታግዷል'
                            : 'Deactivated'
                          : isAm
                            ? 'ቀዳሚ'
                            : 'Former'}
                    </span>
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
      title={isAm ? 'የሰራተኞች እና የሚና ታሪክ' : 'Staff & Role History'}
      subtitle={
        isAm
          ? 'ሚናዎች፣ ፈቃዶች፣ ማንቃት እና ማገድ — በማን፣ መቼ እና ከምን ወደ ምን እንደተቀየሩ'
          : 'Role assignments, permission updates, activations, and deactivations — who, what, when, and from what to what'
      }
      lang={lang}
      items={data?.items ?? []}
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
      people={data?.people ?? []}
      fromDate={fromDate}
      onFromDateChange={(val) => {
        setFromDate(val);
        setPage(1);
      }}
      toDate={toDate}
      onToDateChange={(val) => {
        setToDate(val);
        setPage(1);
      }}
      onPageChange={setPage}
      onResetFilters={resetFilters}
      onRefresh={() => void refetch()}
      topSummary={roleHoldersCard}
      extraFilter={
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as 'ALL' | StaffRole);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'በሚና ማጣሪያ' : 'Filter by role'}
        >
          <option value="ALL">{isAm ? 'ሁሉም ሚናዎች' : 'All Roles'}</option>
          <option value="CEO">{isAm ? 'ዋና ሥራ አስፈጻሚ' : 'CEO'}</option>
          <option value="SUPER_ADMIN">
            {isAm ? 'የስርዓት አስተዳዳሪ' : 'System Admin'}
          </option>
          <option value="OPERATIONS">
            {isAm ? 'የኦፕሬሽን ባለሙያ' : 'Operational Officer'}
          </option>
          <option value="FINANCE">
            {isAm ? 'የፋይናንስ ባለሙያ' : 'Finance Officer'}
          </option>
        </select>
      }
    />
  );
}
