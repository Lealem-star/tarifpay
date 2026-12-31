import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  History,
  Languages,
  LogOut,
  RefreshCw,
  RotateCcw,
  Route,
  Search,
  Ticket,
  Trophy,
  User,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from '../../components/ToastProvider';
import { formatAddisDate, formatEtb, tr } from '../../lib/api';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import {
  useGetPassengerEntriesQuery,
  useGetPassengerRefundHistoryQuery,
} from '../../store/api/tarifpayApi';
import type {
  Lang,
  PassengerEntriesResponse,
  PassengerProfile,
  TravelRecord,
} from '../../types';

export function PassengerProfilePage({
  lang,
  passenger,
  travels,
  onUpdateName,
  onChangeLang,
  onOpenEntries,
  onOpenHistory,
  onLogout,
}: {
  lang: Lang;
  passenger: PassengerProfile;
  travels: TravelRecord[];
  onUpdateName: (name: string) => Promise<void>;
  onChangeLang: (lang: Lang) => void;
  onOpenEntries: () => void;
  onOpenHistory: () => void;
  onLogout: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(passenger.fullName);
  const avgCost =
    passenger.totalTrips > 0 ? passenger.totalSpent / passenger.totalTrips : 0;

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-300 bg-slate-50 text-slate-400">
            <User className="h-8 w-8" />
          </div>
          <div className="flex-1">
            <div className="text-lg font-bold text-slate-900">
              {passenger.fullName}
            </div>
            {passenger.phone && (
              <div className="text-xs font-medium text-slate-500">
                +251{passenger.phone}
              </div>
            )}
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="mt-1.5 inline-flex items-center gap-1 rounded-xl bg-[#FDB82B] px-3 py-1.5 text-xs font-bold text-[#2B1D00]"
            >
              {tr(lang, 'Edit Profile')} <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {editing && (
          <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                if (nameInput.trim().length >= 2) {
                  await onUpdateName(nameInput.trim());
                  setEditing(false);
                }
              }}
              className="rounded-xl bg-[#22B455] px-4 py-2 text-xs font-bold text-white"
            >
              {tr(lang, 'Save')}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenEntries}
        className="flex w-full items-center justify-between rounded-2xl bg-[#0B2239] p-4 text-left text-white shadow-sm"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B2239]">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              {tr(lang, 'My Entries')}
            </div>
            <div className="text-base font-extrabold">
              {lang === 'am'
                ? 'የዘመቻ ዕጣ ቁጥሮችዎን ይመልከቱ'
                : 'View Your Campaign Lottery Entries'}
            </div>
            <div className="text-xs text-slate-300">
              {lang === 'am'
                ? '1 የተከፈለ ወንበር = 1 የዕጣ ቁጥር'
                : '1 paid seat = 1 verified lottery entry'}
            </div>
          </div>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
          <ArrowRight className="h-4 w-4 text-amber-300" />
        </span>
      </button>

      <div>
        <h3 className="mb-2 text-base font-bold text-slate-900">
          {tr(lang, 'Travel Summary')}
        </h3>
        <div className="grid grid-cols-3 gap-2.5">
          <SummaryCard
            icon={BarChart3}
            label={tr(lang, 'Total Trips')}
            value={String(passenger.totalTrips)}
          />
          <SummaryCard
            icon={Route}
            label={tr(lang, 'Total Spent')}
            value={`${formatEtb(passenger.totalSpent)} ETB`}
          />
          <SummaryCard
            icon={BarChart3}
            label={tr(lang, 'Avg. Cost')}
            value={`${avgCost.toFixed(1)} Birr`}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          {tr(lang, 'Recent Travels')}
        </h3>
        {travels.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            {tr(lang, 'No travel history yet.')}
          </p>
        ) : (
          <div className="mt-2 divide-y divide-slate-100">
            {travels.slice(0, 3).map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-semibold text-slate-800">
                    {t.driver.fullName}
                    {t.seatNumber ? ` · Seat ${t.seatNumber}` : ''}
                  </div>
                  <div className="text-xs text-slate-400">
                    {t.route ? `${t.route.fromName} → ${t.route.toName}` : t.driver.carModel}
                  </div>
                </div>
                <span className="font-bold text-emerald-600">
                  {formatEtb(t.amount)} ETB
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Profile Settings — Language Selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#D99B00]">
              <Languages className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {tr(lang, 'Settings')}
              </div>
              <div className="text-xs text-slate-500">
                {tr(lang, 'App Language')}
              </div>
            </div>
          </div>

          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                onChangeLang('am');
                toast.info('ቋንቋ ወደ አማርኛ ተቀይሯል።');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                lang === 'am'
                  ? 'bg-[#FDB82B] text-[#2B1D00] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              አማርኛ
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeLang('en');
                toast.info('App language set to English.');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                lang === 'en'
                  ? 'bg-[#FDB82B] text-[#2B1D00] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3 pt-1">
        <button
          type="button"
          onClick={onOpenHistory}
          className="rounded-full border border-[#FDB82B] bg-white px-6 py-2.5 text-sm font-bold text-amber-800 shadow-xs"
        >
          {tr(lang, 'View Full History')}
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{tr(lang, 'Logout')}</span>
        </button>
      </div>
    </div>
  );
}

export function TravelHistoryPage({
  lang,
  passenger,
  travels,
}: {
  lang: Lang;
  passenger: PassengerProfile;
  travels: TravelRecord[];
}) {
  const isAm = lang === 'am';
  const [section, setSection] = useState<'travels' | 'refunds'>('travels');
  const [refundStatus, setRefundStatus] = useState('ALL');
  const [refundSearch, setRefundSearch] = useState('');
  const [debouncedRefundSearch, setDebouncedRefundSearch] = useState('');
  const [refundPage, setRefundPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedRefundSearch(refundSearch);
      setRefundPage(1);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [refundSearch]);

  const {
    data: refundHistory,
    isFetching: loadingRefunds,
    error: refundQueryError,
    refetch: refetchRefunds,
  } = useGetPassengerRefundHistoryQuery({
    status: refundStatus,
    search: debouncedRefundSearch,
    page: refundPage,
    pageSize: 10,
  });

  const refundError =
    refundQueryError && 'message' in refundQueryError
      ? String(refundQueryError.message)
      : refundQueryError
        ? isAm
          ? 'የተመላሽ ታሪክን መጫን አልተቻለም።'
          : 'Failed to load refund history.'
        : null;

  const avgCost =
    passenger.totalTrips > 0 ? passenger.totalSpent / passenger.totalTrips : 0;
  const refundRows = refundHistory?.refunds ?? [];
  const refundTimeline = refundHistory?.items ?? [];

  return (
    <div className="space-y-4 p-4">
      <div className="grid grid-cols-3 gap-2.5">
        <SummaryCard
          icon={BarChart3}
          label={tr(lang, 'Total Trips')}
          value={String(passenger.totalTrips)}
        />
        <SummaryCard
          icon={Route}
          label={tr(lang, 'Total Spent')}
          value={`${formatEtb(passenger.totalSpent)} ETB`}
        />
        <SummaryCard
          icon={BarChart3}
          label={tr(lang, 'Avg. Cost')}
          value={`${avgCost.toFixed(1)} ETB`}
        />
      </div>

      {/* Sub-navigation between Travels and Refund History */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setSection('travels')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            section === 'travels'
              ? 'bg-[#0B2239] text-white'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Route className="h-3.5 w-3.5" />
          <span>{isAm ? 'የጉዞ ታሪክ' : 'Travels'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('refunds')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            section === 'refunds'
              ? 'bg-[#0B2239] text-white'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>
            {isAm ? 'የተመላሽ ታሪክ' : 'Refund History'}
            {refundRows.length > 0 ? ` (${refundRows.length})` : ''}
          </span>
        </button>
      </div>

      {section === 'travels' ? (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          {tr(lang, 'Recent Travels')}
        </h3>
        {travels.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            {isAm ? 'እስካሁን ምንም ጉዞ አልተመዘገበም።' : 'No travels recorded yet.'}
          </p>
        ) : (
          <div className="mt-2 divide-y divide-slate-100">
            {travels.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">
                    {t.driver.fullName} ({t.driver.plateNumber})
                  </div>
                  <div className="text-xs text-slate-500">
                    {t.route ? `${t.route.fromName} → ${t.route.toName}` : t.driver.carModel}
                    {t.seatNumber ? ` · Seat ${t.seatNumber}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    {formatEtb(t.amount)} ETB
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {formatAddisDate(t.createdAt, lang)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      ) : (
      <div className="space-y-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <History className="h-4 w-4 text-[#D99B00]" />
              <span>{isAm ? 'የተመላሽ ጥያቄ ታሪክዎ' : 'Your Refund History'}</span>
            </h3>
            <button
              type="button"
              onClick={() => void refetchRefunds()}
              disabled={loadingRefunds}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700"
            >
              <RefreshCw className={`h-3 w-3 ${loadingRefunds ? 'animate-spin' : ''}`} />
              <span>{tr(lang, 'Refresh')}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={refundSearch}
                onChange={(e) => setRefundSearch(e.target.value)}
                placeholder={isAm ? 'ትዕዛዝ ወይም ምክንያት ይፈልጉ...' : 'Search order ref or reason...'}
                className="w-full bg-transparent text-xs text-slate-800 outline-none"
              />
            </div>
            <select
              value={refundStatus}
              onChange={(e) => {
                setRefundStatus(e.target.value);
                setRefundPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 outline-none"
            >
              <option value="ALL">{isAm ? 'ሁሉም' : 'All Status'}</option>
              <option value="PENDING">{isAm ? 'በመጠባበቅ ላይ' : 'Pending'}</option>
              <option value="APPROVED">{isAm ? 'ጸድቋል' : 'Approved'}</option>
              <option value="REJECTED">{isAm ? 'ውድቅ የተደረገ' : 'Rejected'}</option>
              <option value="COMPLETED">{isAm ? 'ተጠናቋል' : 'Completed'}</option>
            </select>
          </div>

          {refundError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {refundError}
            </div>
          )}

          {refundRows.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-2">
              {refundRows.map((r) => (
                <div
                  key={r.refundId}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      {r.merchOrderId}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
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
                  </div>
                  <div className="mt-1 font-semibold text-slate-800">
                    {r.grossAmount} · {r.driverName} (#{r.driverCode})
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">{r.reason}</div>
                  {r.transferReference && (
                    <div className="mt-1 font-mono text-[11px] text-emerald-700">
                      {isAm ? 'ማጣቀሻ፡ ' : 'Transfer Ref: '}
                      {r.transferReference}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-100 pt-2">
            {refundTimeline.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                {isAm
                  ? 'ምንም የተመላሽ ታሪክ አልተመዘገበም።'
                  : 'No refund updates recorded for your account yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {refundTimeline.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                  >
                    <p className="font-semibold text-slate-900">
                      {isAm ? item.summaryAm : item.summaryEn}
                    </p>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {formatEthiopianDateTime(item.createdAt, lang)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(refundHistory?.totalPages ?? 1) > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
              <button
                type="button"
                disabled={refundPage <= 1}
                onClick={() => setRefundPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-bold text-slate-700 disabled:opacity-40"
              >
                {isAm ? 'ቀዳሚ' : 'Prev'}
              </button>
              <span className="font-bold text-slate-600">
                {refundPage} / {refundHistory?.totalPages ?? 1}
              </span>
              <button
                type="button"
                disabled={refundPage >= (refundHistory?.totalPages ?? 1)}
                onClick={() =>
                  setRefundPage((p) =>
                    Math.min(refundHistory?.totalPages ?? 1, p + 1),
                  )
                }
                className="rounded-lg border border-slate-200 px-3 py-1 font-bold text-slate-700 disabled:opacity-40"
              >
                {isAm ? 'ቀጣይ' : 'Next'}
              </button>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

function EntryStatusBadge({ status, lang }: { status: string; lang: Lang }) {
  const styles: Record<string, string> = {
    VALID: 'bg-emerald-100 text-emerald-800',
    SELECTED: 'bg-amber-100 text-amber-900',
    WINNER_CONFIRMED: 'bg-amber-400 text-[#0B2239]',
    INVALIDATED: 'bg-rose-100 text-rose-700',
    NOT_SELECTED: 'bg-slate-100 text-slate-600',
    PENDING: 'bg-sky-100 text-sky-800',
  };
  const amLabels: Record<string, string> = {
    VALID: 'ትክክለኛ',
    SELECTED: 'ተመርጧል',
    WINNER_CONFIRMED: 'አሸናፊ',
    INVALIDATED: 'ተሰርዟል',
    NOT_SELECTED: 'አልተመረጠም',
    PENDING: 'በመጠባበቅ ላይ',
  };
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
        styles[status] ?? 'bg-slate-100 text-slate-700'
      }`}
    >
      {lang === 'am' ? amLabels[status] ?? status : status.replace('_', ' ')}
    </span>
  );
}

export function PassengerEntriesPage({ lang }: { lang: Lang }) {
  const {
    data,
    isFetching: loading,
    error: queryError,
    refetch: loadEntries,
  } = useGetPassengerEntriesQuery();

  const error =
    queryError && 'message' in queryError
      ? queryError.message
      : queryError
        ? 'Unable to load your entries.'
        : null;

  if (loading && !data) {
    return (
      <div className="flex min-h-[320px] items-center justify-center p-6">
        <div
          role="status"
          aria-label="Loading entries"
          className="h-12 w-12 animate-spin rounded-full border-4 border-amber-200 border-t-[#FDB82B]"
        />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-4">
        <div className="rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-xs">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <div className="mt-3 text-base font-bold text-slate-900">
            {lang === 'am' ? 'ዕጣዎችን መጫን አልተቻለም' : 'Could not load entries'}
          </div>
          <p className="mt-1 text-xs text-slate-500">{error}</p>
          <button
            type="button"
            onClick={() => void loadEntries()}
            className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#FDB82B] px-5 py-2.5 text-xs font-extrabold text-[#2B1D00]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tr(lang, 'Retry Connection')}
          </button>
        </div>
      </div>
    );
  }

  const active = data?.activeCampaign ?? null;
  const closed = data?.closedCampaign ?? null;
  const featured = active ?? closed;
  const activeEntries = (data?.entries ?? []).filter(
    (e) => active && e.campaign.id === active.id,
  );
  const pastEntries = (data?.entries ?? []).filter(
    (e) => !active || e.campaign.id !== active.id,
  );

  return (
    <div className="space-y-4 p-4">
      {/* Header + Refresh */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-slate-900">
          {tr(lang, 'My Entries')}
        </h2>
        <button
          type="button"
          onClick={() => void loadEntries()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {lang === 'am' ? 'አድስ' : 'Refresh'}
        </button>
      </div>

      {/* Campaign Summary Banner */}
      {featured ? (
        <div className="rounded-3xl bg-[#0B2239] p-5 text-white shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold text-amber-300">
              <Trophy className="h-3.5 w-3.5" />
              {active
                ? lang === 'am'
                  ? 'ንቁ ዘመቻ'
                  : 'ACTIVE CAMPAIGN'
                : lang === 'am'
                  ? 'ዘመቻው ተዘግቷል'
                  : `CAMPAIGN ${featured.status}`}
            </span>
            <span className="font-mono text-xs font-bold text-slate-300">
              {featured.code}
            </span>
          </div>

          <div className="mt-3 text-lg font-extrabold">{featured.name}</div>
          {featured.prize && (
            <div className="mt-1 text-sm font-semibold text-amber-300">
              {lang === 'am' ? 'የተሳፋሪ ሽልማት: ' : 'Passenger Prize: '}
              {featured.prize.prizeName}
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-3">
            <div>
              <div className="text-[11px] text-slate-300">
                {lang === 'am' ? 'ትክክለኛ ዕጣዎች' : 'Total Valid Entries'}
              </div>
              <div className="mt-0.5 text-2xl font-extrabold text-[#FDB82B]">
                {data?.totalValidEntries ?? 0}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[11px] text-slate-300">
                <Calendar className="h-3 w-3" />
                <span>{lang === 'am' ? 'የመዝጊያ ቀን' : 'Closing Date'}</span>
              </div>
              <div className="mt-1 text-xs font-bold text-white">
                {formatAddisDate(featured.endDate, lang)}
              </div>
            </div>
          </div>

          {!active && (
            <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
              {lang === 'am'
                ? 'ይህ ዘመቻ ተዘግቷል። አዲስ ዕጣዎች አይሰጡም።'
                : 'This campaign is closed to new entries. Confirmed entries remain recorded for draw verification.'}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-xs">
          <Ticket className="mx-auto h-9 w-9 text-slate-300" />
          <div className="mt-2 text-sm font-bold text-slate-900">
            {lang === 'am'
              ? 'በአሁኑ ጊዜ ንቁ የዕጣ ዘመቻ የለም'
              : 'No active lottery campaign right now'}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {lang === 'am'
              ? 'የተመዘገበ ዘመቻ ሲጀመር በተከፈለ ወንበር መሰረት ዕጣዎች እዚህ ይታያሉ።'
              : 'Once an authorized campaign begins, every confirmed seat payment creates a verified entry here.'}
          </p>
        </div>
      )}

      {/* Active Campaign Entries */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'am' ? 'የዘመቻ ዕጣ ቁጥሮች' : 'Your Confirmed Entries'}
          </h3>
          <span className="text-xs font-semibold text-slate-400">
            {active ? activeEntries.length : (data?.entries.length ?? 0)}
          </span>
        </div>

        {(active ? activeEntries : data?.entries ?? []).length === 0 ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-slate-200" />
            <p className="mt-2 text-xs text-slate-500">
              {lang === 'am'
                ? 'ገና የዘመቻ ዕጣ ቁጥር የለዎትም። በAddisPay ወንበር ሲከፍሉ በቀጥታ ይፈጠራል።'
                : 'No entries issued yet. Complete an AddisPay seat payment during an active campaign to earn entries.'}
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {(active ? activeEntries : data?.entries ?? []).map((entry) => (
              <EntryItemCard
                key={entry.publicEntryNumber}
                entry={entry}
                lang={lang}
              />
            ))}
          </div>
        )}
      </div>

      {/* Past Campaign Entries */}
      {active && pastEntries.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">
            {tr(lang, 'Past Campaign Entries')}
          </h3>
          <div className="mt-3 space-y-2.5">
            {pastEntries.map((entry) => (
              <EntryItemCard
                key={entry.publicEntryNumber}
                entry={entry}
                lang={lang}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EntryItemCard({
  entry,
  lang,
}: {
  entry: PassengerEntriesResponse['entries'][number];
  lang: Lang;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm font-extrabold text-[#0B2239]">
          {entry.publicEntryNumber}
        </span>
        <EntryStatusBadge status={entry.status} lang={lang} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-y-1 text-[11px] text-slate-600">
        <div>
          <span className="text-slate-400">
            {lang === 'am' ? 'ቀን: ' : 'Date: '}
          </span>
          {formatAddisDate(entry.issuedAt, lang)}
        </div>
        <div className="text-right">
          <span className="text-slate-400">
            {lang === 'am' ? 'ወንበሮች: ' : 'Seats: '}
          </span>
          {entry.seatsInPurchase}
          {entry.seatNumber ? ` (#${entry.seatNumber})` : ''}
        </div>
        {entry.paymentReference && (
          <div className="col-span-2 truncate font-mono text-[10px] text-slate-500">
            Ref: {entry.paymentReference}
          </div>
        )}
      </div>
      {entry.status === 'INVALIDATED' && entry.invalidationReason && (
        <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{entry.invalidationReason}</span>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BarChart3;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs">
      <Icon className="mx-auto h-5 w-5 text-[#FDB82B]" />
      <div className="mt-1.5 text-[11px] font-semibold text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-extrabold text-slate-900">{value}</div>
    </div>
  );
}
