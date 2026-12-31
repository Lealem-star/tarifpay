import {
  ChevronLeft,
  ChevronRight,
  FileText,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { EthiopianDatePicker } from '../../components/admin/EthiopianDatePicker';
import {
  formatEthiopianDateTime,
  formatEthiopianDateYmd,
} from '../../lib/ethiopianCalendar';
import { useGetAdminAuditLogsQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';

type DateMode = 'latest' | 'single' | 'range' | 'all';

interface AuditLogsPageProps {
  lang?: Lang;
}

function getPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

function parseAuditJson(raw?: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function AuditLogsPage({ lang = 'en' }: AuditLogsPageProps) {
  const [dateMode, setDateMode] = useState<DateMode>('latest');
  const [selectedDate, setSelectedDate] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [actorType, setActorType] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(timer);
  }, [search]);

  const {
    data,
    isFetching: loading,
    error: queryError,
    refetch,
  } = useGetAdminAuditLogsQuery({
    page,
    pageSize,
    date:
      dateMode === 'latest'
        ? 'latest'
        : dateMode === 'single' && selectedDate
          ? selectedDate
          : undefined,
    from: dateMode === 'range' && fromDate ? fromDate : undefined,
    to: dateMode === 'range' && toDate ? toDate : undefined,
    actorType,
    status: statusFilter,
    search: debouncedSearch,
  });

  const error =
    queryError && 'message' in queryError
      ? queryError.message
      : queryError
        ? 'Failed to load audit logs'
        : null;

  useEffect(() => {
    if (data?.latestDate && !selectedDate) {
      setSelectedDate(data.latestDate);
    }
    if (data && data.page !== page) {
      setPage(data.page);
    }
  }, [data, selectedDate, page]);

  function resetToLatest() {
    setDateMode('latest');
    if (data?.latestDate) setSelectedDate(data.latestDate);
    setFromDate('');
    setToDate('');
    setActorType('ALL');
    setStatusFilter('ALL');
    setSearch('');
    setPage(1);
  }

  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? page;
  const items = data?.items ?? [];
  const startIndex = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(total, currentPage * pageSize);

  const latestEthLabel = data?.latestDate
    ? formatEthiopianDateYmd(data.latestDate, lang)
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">
          {lang === 'am' ? 'የኦዲት መዝገቦች' : 'Audit Logs'}
        </h1>

        <button
          type="button"
          onClick={() => void refetch()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {lang === 'am' ? 'አድስ' : 'Refresh'}
        </button>
      </div>

      {/* Filters Card */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Date Mode Pills */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(
              [
                [
                  'latest',
                  latestEthLabel
                    ? `${lang === 'am' ? 'የቅርብ ቀን' : 'Latest Date'} (${latestEthLabel})`
                    : lang === 'am'
                      ? 'የቅርብ ቀን'
                      : 'Latest Date',
                ],
                ['single', lang === 'am' ? 'ቀን ምረጥ' : 'Pick Date'],
                ['range', lang === 'am' ? 'የቀን ክልል' : 'Date Range'],
                ['all', lang === 'am' ? 'ሁሉም ቀናት' : 'All Dates'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setDateMode(mode);
                  if (mode === 'single' && !selectedDate && data?.latestDate) {
                    setSelectedDate(data.latestDate);
                  }
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  dateMode === mode
                    ? 'bg-[#0B2239] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Ethiopian Calendar Date Pickers */}
          <div className="flex flex-wrap items-center gap-2">
            {dateMode === 'single' && (
              <EthiopianDatePicker
                lang={lang}
                label={lang === 'am' ? 'ቀን:' : 'Date:'}
                value={selectedDate}
                onChange={(gYmd) => {
                  setSelectedDate(gYmd);
                  setDateMode('single');
                  setPage(1);
                }}
              />
            )}

            {dateMode === 'range' && (
              <div className="flex flex-wrap items-center gap-2">
                <EthiopianDatePicker
                  lang={lang}
                  label={lang === 'am' ? 'ከ:' : 'From:'}
                  value={fromDate}
                  onChange={(gYmd) => {
                    setFromDate(gYmd);
                    setPage(1);
                  }}
                />
                <EthiopianDatePicker
                  lang={lang}
                  label={lang === 'am' ? 'እስከ:' : 'To:'}
                  value={toDate}
                  onChange={(gYmd) => {
                    setToDate(gYmd);
                    setPage(1);
                  }}
                />
              </div>
            )}

            {dateMode === 'latest' && (
              <EthiopianDatePicker
                lang={lang}
                label={lang === 'am' ? 'ወደ ቀን ሂድ:' : 'Filter date:'}
                value={selectedDate}
                onChange={(gYmd) => {
                  setSelectedDate(gYmd);
                  setDateMode('single');
                  setPage(1);
                }}
              />
            )}
          </div>
        </div>

        {/* Search + Actor + Status + Page Size + Reset */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex min-w-56 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                lang === 'am'
                  ? 'ድርጊት፣ ተጠቃሚ፣ IP ወይም ዝርዝር ይፈልጉ...'
                  : 'Search action, actor ID, IP, or details...'
              }
              className="w-full bg-transparent text-xs text-slate-800 outline-none"
            />
          </div>

          <select
            value={actorType}
            onChange={(e) => {
              setActorType(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Actors</option>
            <option value="ADMIN">Admin</option>
            <option value="PASSENGER">Passenger</option>
            <option value="DRIVER">Driver</option>
            <option value="SYSTEM">System</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
          </select>

          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value={10}>10 / page</option>
            <option value={20}>20 / page</option>
            <option value={50}>50 / page</option>
          </select>

          {(dateMode !== 'latest' ||
            actorType !== 'ALL' ||
            statusFilter !== 'ALL' ||
            search.trim() !== '') && (
            <button
              type="button"
              onClick={resetToLatest}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-700">
            <FileText className="h-4 w-4 text-amber-600" />
            <span>
              {dateMode === 'latest'
                ? data?.effectiveDate
                  ? `${lang === 'am' ? 'የቅርብ ቀን:' : 'Latest date:'} ${formatEthiopianDateYmd(data.effectiveDate, lang)}`
                  : lang === 'am'
                    ? 'የቅርብ ቀን መዝገቦች'
                    : 'Latest date logs'
                : dateMode === 'single'
                  ? `${lang === 'am' ? 'የተመረጠ ቀን:' : 'Date:'} ${
                      selectedDate ? formatEthiopianDateYmd(selectedDate, lang) : '—'
                    }`
                  : dateMode === 'range'
                    ? `${fromDate ? formatEthiopianDateYmd(fromDate, lang) : '…'} – ${
                        toDate ? formatEthiopianDateYmd(toDate, lang) : '…'
                      }`
                    : lang === 'am'
                      ? 'ሁሉም ቀናት'
                      : 'All dates'}
            </span>
          </div>
          <div className="font-medium text-slate-500">
            {total === 0
              ? '0 entries'
              : `Showing ${startIndex}–${endIndex} of ${total} ${
                  total === 1 ? 'entry' : 'entries'
                }`}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">
                  {lang === 'am' ? 'ቀን እና ሰዓት' : 'Date & Time'}
                </th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    Loading audit logs...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    No audit logs found for the selected date and filters
                  </td>
                </tr>
              ) : (
                items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatEthiopianDateTime(log.createdAt, lang)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        {log.actorType}
                      </span>
                      {log.actorId ? (
                        <span className="ml-1.5 font-mono text-[11px] text-slate-600">
                          {log.actorId}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      <div>{log.action}</div>
                      {log.targetType && (
                        <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                          {log.targetType}
                          {log.targetId ? `: ${log.targetId}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          log.status === 'SUCCESS'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-500">
                      {log.ip ?? '-'}
                    </td>
                    <td className="max-w-lg px-4 py-3 text-slate-600">
                      {log.details && (
                        <div className="break-words">{log.details}</div>
                      )}
                      {(() => {
                        const prev = parseAuditJson(log.previousValues);
                        const next = parseAuditJson(log.newValues);
                        if (!prev && !next) {
                          return log.details ? null : '-';
                        }
                        const keys = Array.from(
                          new Set([
                            ...Object.keys(prev ?? {}),
                            ...Object.keys(next ?? {}),
                          ]),
                        );
                        return (
                          <div className="mt-1.5 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px]">
                            {keys.map((k) => (
                              <div key={k} className="break-all font-mono">
                                <span className="font-bold text-slate-700">{k}:</span>{' '}
                                {prev && k in prev ? (
                                  <>
                                    <span className="text-rose-700">
                                      {typeof prev[k] === 'object'
                                        ? JSON.stringify(prev[k])
                                        : String(prev[k])}
                                    </span>
                                    <span className="mx-1 text-slate-400">→</span>
                                  </>
                                ) : null}
                                {next && k in next ? (
                                  <span className="text-emerald-700">
                                    {typeof next[k] === 'object'
                                      ? JSON.stringify(next[k])
                                      : String(next[k])}
                                  </span>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Page-by-Page Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs">
          <div className="font-medium text-slate-500">
            Page {currentPage} of {totalPages}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading || currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>

            {getPageNumbers(currentPage, totalPages).map((entry, idx) =>
              entry === 'ellipsis' ? (
                <span key={`e-${idx}`} className="px-1.5 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  disabled={loading}
                  onClick={() => setPage(entry)}
                  className={`min-w-8 rounded-lg px-2.5 py-1.5 font-bold transition ${
                    entry === currentPage
                      ? 'bg-[#0B2239] text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {entry}
                </button>
              ),
            )}

            <button
              type="button"
              disabled={loading || currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
