import { useEffect, useState } from 'react';
import { formatEthiopianDateTime } from '../../lib/ethiopianCalendar';
import { useGetCampaignsHistoryQuery } from '../../store/api/tarifpayApi';
import type { Lang } from '../../types';
import { HistoryPanel } from './HistoryPanel';

interface CampaignHistorySectionProps {
  campaignId?: string;
  lang?: Lang;
}

type CampaignEventFilter =
  | 'ALL'
  | 'CREATION'
  | 'APPROVAL'
  | 'DRAW'
  | 'WINNER'
  | 'LIFECYCLE';

export function CampaignHistorySection({
  campaignId,
  lang = 'en',
}: CampaignHistorySectionProps) {
  const isAm = lang === 'am';
  const [eventType, setEventType] = useState<CampaignEventFilter>('ALL');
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
  } = useGetCampaignsHistoryQuery({
    campaignId,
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
          ? 'የዘመቻ ታሪክን መጫን አልተቻለም።'
          : 'Failed to load campaign history.'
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

  const campaigns = data?.campaigns ?? [];

  const summaryCard = (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {isAm
              ? 'የዘመቻ ሂደት እና የዕጣ ማጠቃለያ'
              : 'Campaign Lifecycle, Approvals & Draws Summary'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {isAm
              ? 'መፈጠር፣ መጽደቅ፣ የዕጣ እገዳ፣ ዕጣ መውጣት እና የአሸናፊ ማረጋገጫ'
              : 'Creation, regulatory approval, frozen pools, executed draws, and verified winners'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          {campaigns.length} {isAm ? 'ዘመቻዎች' : 'campaigns'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">{isAm ? 'ዘመቻ' : 'Campaign'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ሁኔታ' : 'Status'}</th>
              <th className="px-4 py-2.5">{isAm ? 'የተፈጠረው በ' : 'Created'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ያጸደቀው' : 'Approved'}</th>
              <th className="px-4 py-2.5">{isAm ? 'ዕጣዎች (የታገዱ / የወጡ)' : 'Draws (Frozen / Executed)'}</th>
              <th className="px-4 py-2.5">{isAm ? 'አሸናፊዎች (የተረጋገጡ / ሽልማት)' : 'Winners (Verified / Awarded)'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {campaigns.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {isAm
                    ? 'ምንም የዘመቻ መዝገብ አልተገኘም።'
                    : 'No campaigns match the selected filters.'}
                </td>
              </tr>
            ) : (
              campaigns.map((c) => (
                <tr key={c.campaignId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{c.code}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    <div className="font-semibold text-slate-900">
                      {c.createdByName === 'Not recorded' && isAm
                        ? 'አልተመዘገበም'
                        : c.createdByName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatEthiopianDateTime(c.createdAt, lang)}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {c.approvedAt ? (
                      <>
                        <div className="font-semibold text-slate-900">
                          {c.approvedByName === 'Not recorded' && isAm
                            ? 'አልተመዘገበም'
                            : c.approvedByName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatEthiopianDateTime(c.approvedAt, lang)}
                          {c.approvalReference ? ` · ${c.approvalReference}` : ''}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">
                        {isAm ? 'ገና አልጸደቀም' : 'Pending'}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700">
                    {c.frozenCount} / {c.drawnCount}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700">
                    {c.verifiedWinnersCount} / {c.awardedWinnersCount}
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
      title={isAm ? 'የዘመቻዎች እና የዕጣ ታሪክ' : 'Campaigns & Lottery History'}
      subtitle={
        isAm
          ? 'ዘመቻ መፈጠር፣ መጽደቅ፣ የዕጣ ዝርዝር ማገድ፣ ዕጣ መውጣት እና የአሸናፊ ማረጋገጫ'
          : 'Created, approved, frozen pools, executed draws, winner verifications, and handovers.'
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
          value={eventType}
          onChange={(e) => {
            setEventType(e.target.value as CampaignEventFilter);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          aria-label={isAm ? 'የክስተት ዓይነት' : 'Filter by campaign event'}
        >
          <option value="ALL">{isAm ? 'ሁሉም ክስተቶች' : 'All Campaign Events'}</option>
          <option value="CREATION">{isAm ? 'መፈጠር / ረቂቅ' : 'Created & Drafts'}</option>
          <option value="APPROVAL">{isAm ? 'ማጽደቅ' : 'Submitted & Approved'}</option>
          <option value="DRAW">{isAm ? 'ዕጣ (እገዳ / ውጤት)' : 'Pool Frozen & Draws'}</option>
          <option value="WINNER">{isAm ? 'አሸናፊ እና ሽልማት' : 'Winner Verified & Award'}</option>
          <option value="LIFECYCLE">{isAm ? 'የሁኔታ ለውጥ' : 'Lifecycle Updates'}</option>
        </select>
      }
    />
  );
}
