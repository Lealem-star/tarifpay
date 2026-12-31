import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import type { HistoryPersonOption, Lang, ReadableHistoryItem } from '../../types';
import { EthiopianDatePicker } from './EthiopianDatePicker';

interface HistoryPanelProps {
  title: string;
  subtitle?: string;
  lang?: Lang;
  items: ReadableHistoryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  loading?: boolean;
  error?: string | null;
  search: string;
  onSearchChange: (val: string) => void;
  person: string;
  onPersonChange: (val: string) => void;
  people: HistoryPersonOption[];
  fromDate: string;
  onFromDateChange: (val: string) => void;
  toDate: string;
  onToDateChange: (val: string) => void;
  onPageChange: (nextPage: number) => void;
  onResetFilters: () => void;
  onRefresh: () => void;
  extraFilter?: ReactNode;
  topSummary?: ReactNode;
}

export function HistoryPanel({
  title,
  subtitle,
  lang = 'en',
  items,
  total,
  page,
  pageSize,
  totalPages,
  loading = false,
  error = null,
  search,
  onSearchChange,
  person,
  onPersonChange,
  people,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  onPageChange,
  onResetFilters,
  onRefresh,
  extraFilter,
  topSummary,
}: HistoryPanelProps) {
  const isAm = lang === 'am';
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const hasFilters =
    search.trim() !== '' ||
    (person !== '' && person !== 'ALL') ||
    fromDate !== '' ||
    toDate !== '';

  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(total, page * pageSize);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
              <Lock className="h-3 w-3" />
              {isAm ? 'ለማንበብ ብቻ' : 'Read-Only'}
            </span>
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isAm ? 'አድስ' : 'Refresh'}</span>
        </button>
      </div>

      {topSummary}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex min-w-52 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isAm
                ? 'ሰው፣ ሚና ወይም ለውጥ ይፈልጉ...'
                : 'Search person, role, or change...'
            }
            className="w-full bg-transparent text-xs text-slate-800 outline-none"
          />
        </div>

        {extraFilter}

        <select
          value={person}
          onChange={(e) => onPersonChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'በሰው ማጣሪያ' : 'Filter by person'}
        >
          <option value="ALL">
            {isAm ? 'ሁሉም ሰዎች' : 'All People'}
          </option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>

        <EthiopianDatePicker
          lang={lang}
          label={isAm ? 'ከ:' : 'From:'}
          value={fromDate}
          onChange={onFromDateChange}
        />

        <EthiopianDatePicker
          lang={lang}
          label={isAm ? 'እስከ:' : 'To:'}
          value={toDate}
          onChange={onToDateChange}
        />

        {hasFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            <span>{isAm ? 'አጽዳ' : 'Reset'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* Timeline List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-[11px] font-semibold text-slate-500">
          <span>{isAm ? 'ከአዲሱ ወደ ቀድሞው' : 'Newest first'}</span>
          <span>
            {total === 0
              ? isAm
                ? '0 መዝገቦች'
                : '0 entries'
              : isAm
                ? `${startIndex}–${endIndex} ከ ${total}`
                : `Showing ${startIndex}–${endIndex} of ${total}`}
          </span>
        </div>

        {loading && items.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            {isAm ? 'ታሪክ በመጫን ላይ...' : 'Loading history...'}
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            {isAm
              ? 'ለተመረጡት ማጣሪያዎች የተመዘገበ ታሪክ የለም።'
              : 'No history recorded for the selected filters.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => {
              const hasChanges = item.changes.length > 0;
              const expanded = Boolean(expandedIds[item.id]);
              return (
                <div key={item.id} className="px-4 py-3.5 transition hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold leading-snug text-slate-900">
                        {isAm ? item.summaryAm : item.summaryEn}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-amber-600" />
                          {formatEthiopianDateTime(item.createdAt, lang)}
                        </span>
                        <span>·</span>
                        <span>
                          {isAm ? 'በ' : 'By'}:{' '}
                          <strong className="text-slate-700">
                            {item.actorName}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {hasChanges && (
                      <button
                        type="button"
                        onClick={() => toggleExpanded(item.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <span>
                          {expanded
                            ? isAm
                              ? 'ዝርዝር ደብቅ'
                              : 'Hide Changes'
                            : isAm
                              ? `ለውጦች (${item.changes.length})`
                              : `Changes (${item.changes.length})`}
                        </span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {hasChanges && expanded && (
                    <div className="mt-2.5 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                      {item.changes.map((c, idx) => (
                        <div
                          key={`${item.id}-${c.field}-${idx}`}
                          className="flex flex-wrap items-baseline gap-1.5 break-words"
                        >
                          <span className="font-bold text-slate-700">
                            {isAm ? c.labelAm : c.labelEn}:
                          </span>
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">
                            {c.oldValue}
                          </span>
                          <span className="text-slate-400">→</span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                            {c.newValue}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs">
          <span className="font-medium text-slate-500">
            {isAm ? `ገጽ ${page} ከ ${totalPages}` : `Page ${page} of ${totalPages}`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>{isAm ? 'ቀዳሚ' : 'Prev'}</span>
            </button>
            <button
              type="button"
              disabled={loading || page >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
            >
              <span>{isAm ? 'ቀጣይ' : 'Next'}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
