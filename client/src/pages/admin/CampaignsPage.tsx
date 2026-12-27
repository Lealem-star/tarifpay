import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FileText,
  Gavel,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CampaignBannersManager } from '../../components/admin/CampaignBannersManager';
import { EthiopianDatePicker } from '../../components/admin/EthiopianDatePicker';
import { adminApiRequest, formatAddisDate } from '../../lib/api';
import {
  addisDateTimeLocalToIso,
  getAddisDateTimeLocal,
  isoToAddisDateTimeLocal,
} from '../../lib/ethiopianCalendar';
import type {
  AdminCampaignEntryItem,
  AdminCampaignItem,
  AdminCampaignOverview,
  CampaignEntryStatus,
  Lang,
  StaffPermission,
} from '../../types';

type SubTab = 'campaigns' | 'banners' | 'entries' | 'draws' | 'reports';

interface CampaignReportResponse {
  campaign: AdminCampaignItem;
  entryIssuanceReport: Array<{
    participantType: string;
    status: string;
    _count: { id: number };
  }>;
  dailyEntryGeneration: Array<{
    day: string;
    participantType: string;
    total: number;
  }>;
  passengerParticipationReport: {
    uniquePassengers: number;
    totalEntries: number;
  };
  driverParticipationReport: {
    uniqueDrivers: number;
    totalEntries: number;
  };
  invalidatedEntryReport: Array<{
    publicEntryNumber: string;
    participantType: string;
    paymentReference: string | null;
    tripReference: string | null;
    invalidationReason: string | null;
    invalidatedAt: string | null;
  }>;
  auditLogs: Array<{
    id: string;
    adminEmail: string;
    action: string;
    entityType: string;
    entityId: string | null;
    reason: string | null;
    createdAt: string;
  }>;
}

export function CampaignsPage({
  lang = 'en',
  permissions = [],
}: {
  lang?: Lang;
  permissions?: StaffPermission[];
}) {
  const canPrepare = permissions.includes('CAMPAIGNS_PREPARE');
  const canApprove = permissions.includes('CAMPAIGNS_APPROVE');
  const canDraw = permissions.includes('CAMPAIGNS_DRAW');
  const canViewReports = permissions.includes('CAMPAIGNS_REPORTS_VIEW');
  const [subTab, setSubTab] = useState<SubTab>(
    !canPrepare && !canApprove && !canDraw && canViewReports
      ? 'reports'
      : 'campaigns',
  );
  const [overview, setOverview] = useState<AdminCampaignOverview | null>(null);
  const [campaigns, setCampaigns] = useState<AdminCampaignItem[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ text: string; ok: boolean } | null>(null);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<AdminCampaignItem | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [terms, setTerms] = useState('');
  const [passengerPrizeName, setPassengerPrizeName] = useState('One Car');
  const [passengerPrizeDesc, setPassengerPrizeDesc] = useState('');
  const [driverPrizeName, setDriverPrizeName] = useState('One Car');
  const [driverPrizeDesc, setDriverPrizeDesc] = useState('');
  const [minTripDurationSec, setMinTripDurationSec] = useState('60');
  const [minTripRiders, setMinTripRiders] = useState('1');

  // Approval gate modal
  const [approveTarget, setApproveTarget] = useState<AdminCampaignItem | null>(null);
  const [approvalRef, setApprovalRef] = useState('');
  const [approvingAuthority, setApprovingAuthority] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [legalConfirmed, setLegalConfirmed] = useState(false);
  const [activateNow, setActivateNow] = useState(false);

  // Entries view state
  const [entries, setEntries] = useState<AdminCampaignEntryItem[]>([]);
  const [entryTypeFilter, setEntryTypeFilter] = useState<'ALL' | 'PASSENGER' | 'DRIVER'>('ALL');
  const [entryStatusFilter, setEntryStatusFilter] = useState<'ALL' | CampaignEntryStatus>('ALL');
  const [entrySearch, setEntrySearch] = useState('');
  const [entryPage, setEntryPage] = useState(1);
  const [entryTotalPages, setEntryTotalPages] = useState(1);

  // Draw controls
  const [reserveCount, setReserveCount] = useState('2');
  const [repeatTargetDrawId, setRepeatTargetDrawId] = useState<string | null>(null);
  const [repeatReason, setRepeatReason] = useState('');
  const [repeatAuthRef, setRepeatAuthRef] = useState('');

  // Report state
  const [report, setReport] = useState<CampaignReportResponse | null>(null);

  const notify = useCallback((text: string, ok = true) => {
    setBanner({ text, ok });
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, list] = await Promise.all([
        adminApiRequest<AdminCampaignOverview>('/admin/campaigns/overview'),
        adminApiRequest<{ campaigns: AdminCampaignItem[] }>('/admin/campaigns'),
      ]);
      setOverview(ov);
      setCampaigns(list.campaigns);
      if (!selectedCampaignId && list.campaigns.length > 0) {
        setSelectedCampaignId(list.campaigns[0].id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load campaigns.', false);
    } finally {
      setLoading(false);
    }
  }, [notify, selectedCampaignId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadEntries = useCallback(async () => {
    if (!selectedCampaignId) {
      setEntries([]);
      return;
    }
    const qs = new URLSearchParams({
      page: String(entryPage),
      limit: '25',
    });
    if (entryTypeFilter !== 'ALL') qs.set('participantType', entryTypeFilter);
    if (entryStatusFilter !== 'ALL') qs.set('status', entryStatusFilter);
    if (entrySearch.trim()) qs.set('search', entrySearch.trim());
    try {
      const res = await adminApiRequest<{
        entries: AdminCampaignEntryItem[];
        pagination: { totalPages: number };
      }>(`/admin/campaigns/${selectedCampaignId}/entries?${qs.toString()}`);
      setEntries(res.entries);
      setEntryTotalPages(res.pagination.totalPages);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load entries.', false);
    }
  }, [entryPage, entrySearch, entryStatusFilter, entryTypeFilter, notify, selectedCampaignId]);

  useEffect(() => {
    if (subTab === 'entries') {
      void loadEntries();
    }
  }, [subTab, loadEntries]);

  const loadReport = useCallback(async () => {
    if (!selectedCampaignId) {
      setReport(null);
      return;
    }
    try {
      const res = await adminApiRequest<CampaignReportResponse>(
        `/admin/campaigns/${selectedCampaignId}/reports`,
      );
      setReport(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load report.', false);
    }
  }, [notify, selectedCampaignId]);

  useEffect(() => {
    if (subTab === 'reports') {
      void loadReport();
    }
  }, [subTab, loadReport]);

  function openCreateForm() {
    setEditingDraft(null);
    const nowMs = Date.now();
    const suggestedEndMs = nowMs + 90 * 24 * 60 * 60 * 1000;
    setName('');
    setCode('');
    setDescription('');
    setStartDate(getAddisDateTimeLocal(nowMs));
    setEndDate(getAddisDateTimeLocal(suggestedEndMs));
    setTerms('');
    setPassengerPrizeName('One Car');
    setPassengerPrizeDesc('');
    setDriverPrizeName('One Car');
    setDriverPrizeDesc('');
    setMinTripDurationSec('60');
    setMinTripRiders('1');
    setFormOpen(true);
  }

  function openEditDraft(c: AdminCampaignItem) {
    setEditingDraft(c);
    setName(c.name);
    setCode(c.code);
    setDescription(c.description ?? '');
    setStartDate(isoToAddisDateTimeLocal(c.startDate));
    setEndDate(isoToAddisDateTimeLocal(c.endDate));
    setTerms(c.termsAndConditions ?? '');
    const pPrize = c.prizes.find((p) => p.participantType === 'PASSENGER');
    const dPrize = c.prizes.find((p) => p.participantType === 'DRIVER');
    const dRule = c.eligibilityRules.find((r) => r.participantType === 'DRIVER');
    setPassengerPrizeName(pPrize?.prizeName ?? 'One Car');
    setPassengerPrizeDesc(pPrize?.prizeDescription ?? '');
    setDriverPrizeName(dPrize?.prizeName ?? 'One Car');
    setDriverPrizeDesc(dPrize?.prizeDescription ?? '');
    setMinTripDurationSec(String(dRule?.minTripDurationSeconds ?? 60));
    setMinTripRiders(String(dRule?.minTripRiders ?? 1));
    setFormOpen(true);
  }

  const previewDurationDays = (() => {
    const s = new Date(addisDateTimeLocalToIso(startDate));
    const e = new Date(addisDateTimeLocalToIso(endDate));
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) return 0;
    return Math.max(1, Math.ceil((e.getTime() - s.getTime()) / (24 * 60 * 60 * 1000)));
  })();

  async function handleSaveCampaign(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        description: description.trim() || null,
        startDate: addisDateTimeLocalToIso(startDate),
        endDate: addisDateTimeLocalToIso(endDate),
        termsAndConditions: terms.trim() || null,
        passengerPrize: {
          prizeName: passengerPrizeName.trim(),
          prizeDescription: passengerPrizeDesc.trim() || null,
        },
        driverPrize: {
          prizeName: driverPrizeName.trim(),
          prizeDescription: driverPrizeDesc.trim() || null,
        },
        driverEligibility: {
          minTripDurationSeconds: Number(minTripDurationSec) || 60,
          minTripRiders: Number(minTripRiders) || 1,
        },
      };

      if (editingDraft) {
        await adminApiRequest(`/admin/campaigns/${editingDraft.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify(`Draft campaign ${payload.code} updated.`);
      } else {
        const res = await adminApiRequest<{ campaign: AdminCampaignItem }>(
          '/admin/campaigns',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        );
        setSelectedCampaignId(res.campaign.id);
        notify(`Campaign ${payload.code} created in DRAFT status.`);
      }
      setFormOpen(false);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save campaign.', false);
    } finally {
      setBusy(false);
    }
  }

  async function runAction(label: string, fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      notify(label);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', false);
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveSubmit(e: FormEvent) {
    e.preventDefault();
    if (!approveTarget) return;
    await runAction(`Campaign ${approveTarget.code} approved.`, async () => {
      await adminApiRequest(`/admin/campaigns/${approveTarget.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approvalReference: approvalRef.trim(),
          approvingAuthority: approvingAuthority.trim(),
          approvalNotes: approvalNotes.trim() || null,
          legalAuthorizationConfirmed: legalConfirmed,
          activateImmediately: activateNow,
        }),
      });
      setApproveTarget(null);
      setApprovalRef('');
      setApprovingAuthority('');
      setApprovalNotes('');
      setLegalConfirmed(false);
      setActivateNow(false);
    });
  }

  const selectedCampaign =
    campaigns.find((c) => c.id === selectedCampaignId) ?? campaigns[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Campaigns &amp; Lottery Entries
          </h1>
          <p className="text-sm text-slate-500">
            Manage configurable campaigns, passenger/driver entries, reconciliation, fair draws, and legal approval gates
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {canPrepare && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FDB82B] px-4 py-2 text-xs font-extrabold text-[#2B1D00] shadow-xs hover:bg-[#f0aa1e]"
            >
              <Plus className="h-4 w-4" />
              New Campaign
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold ${
            banner.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Overview Stats */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <StatTile label="Active" value={overview.stats.activeCampaigns} />
          <StatTile label="Scheduled" value={overview.stats.scheduledCampaigns} />
          <StatTile label="Passenger Entries" value={overview.stats.passengerValidEntries} />
          <StatTile label="Driver Entries" value={overview.stats.driverValidEntries} />
          <StatTile label="Refund Invalidations" value={overview.stats.refundInvalidationCount} />
          <StatTile label="Dupes Prevented" value={overview.stats.duplicatePreventedCount} />
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['campaigns', 'Campaigns', true],
              ['banners', 'Landing Banners', canPrepare || canViewReports],
              ['entries', 'Entries', true],
              ['draws', 'Draws & Winners', canDraw || canApprove],
              ['reports', 'Reports & Audit', canViewReports],
            ] as const
          )
            .filter(([, , visible]) => visible)
            .map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                subTab === id
                  ? 'bg-[#0B2239] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {campaigns.length > 0 && (
          <select
            value={selectedCampaign?.id ?? ''}
            onChange={(e) => {
              setSelectedCampaignId(e.target.value);
              setEntryPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
          >
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name} ({c.status})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Subtab 1: Campaigns */}
      {subTab === 'campaigns' && (
        <div className="space-y-4">
          {campaigns.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No campaigns created yet. Click <strong>New Campaign</strong> to configure a draft.
            </div>
          ) : (
            campaigns.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                        {c.code}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                        {c.status}
                      </span>
                      {c.legalAuthorizationConfirmed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Auth: {c.approvalReference} ({c.approvingAuthority})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          <Lock className="h-3 w-3" />
                          Pending Legal Authorization
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">{c.name}</h2>
                    {c.description && (
                      <p className="mt-1 text-xs text-slate-600">{c.description}</p>
                    )}
                    <div className="mt-2 text-xs text-slate-500">
                      {formatAddisDate(c.startDate)} → {formatAddisDate(c.endDate)} ·{' '}
                      <strong>{c.durationDays} days</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {canPrepare &&
                      (c.status === 'DRAFT' || c.status === 'PENDING_APPROVAL') && (
                        <button
                          type="button"
                          onClick={() => openEditDraft(c)}
                          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Edit Draft
                        </button>
                      )}
                    {canPrepare && c.status === 'DRAFT' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(`Submitted ${c.code} for approval.`, () =>
                            adminApiRequest(`/admin/campaigns/${c.id}/submit-approval`, {
                              method: 'POST',
                            }),
                          )
                        }
                        className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                      >
                        Submit for Approval
                      </button>
                    )}
                    {canApprove && c.status === 'PENDING_APPROVAL' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setApproveTarget(c)}
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        Legal Approval Gate
                      </button>
                    )}
                    {canApprove &&
                      c.status === 'SCHEDULED' &&
                      c.legalAuthorizationConfirmed && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(`Activated ${c.code}.`, () =>
                              adminApiRequest(`/admin/campaigns/${c.id}/activate`, {
                                method: 'POST',
                              }),
                            )
                          }
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Activate
                        </button>
                      )}
                    {canApprove &&
                      (c.status === 'ACTIVE' || c.status === 'SCHEDULED') && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(`Closed ${c.code}.`, () =>
                              adminApiRequest(`/admin/campaigns/${c.id}/close`, {
                                method: 'POST',
                              }),
                            )
                          }
                          className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                        >
                          Close Campaign
                        </button>
                      )}
                    {canApprove && c.status === 'DRAW_COMPLETED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(`Completed ${c.code}.`, () =>
                            adminApiRequest(`/admin/campaigns/${c.id}/complete`, {
                              method: 'POST',
                            }),
                          )
                        }
                        className="rounded-xl bg-[#0B2239] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Finalize Read-Only
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="font-bold text-slate-500">Passenger Pool</div>
                    <div className="mt-1 text-base font-extrabold text-slate-900">
                      {c.counts.passengerValid} valid · {c.counts.passengerInvalid} invalid
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="font-bold text-slate-500">Driver Pool</div>
                    <div className="mt-1 text-base font-extrabold text-slate-900">
                      {c.counts.driverValid} valid · {c.counts.driverInvalid} invalid
                    </div>
                  </div>
                  {c.prizes.map((p) => (
                    <div key={p.participantType} className="rounded-xl bg-amber-50/70 p-3 text-xs">
                      <div className="font-bold text-amber-800">
                        {p.participantType} Prize ({p.prizeStatus})
                      </div>
                      <div className="mt-1 font-extrabold text-slate-900">
                        {p.prizeName}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Subtab 2: Entries */}
      {subTab === 'entries' && selectedCampaign && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-xs font-medium text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Refund reversals &amp; entry invalidations are managed exclusively through the two-step{' '}
              <strong>Refunds</strong> workflow (request → Finance Officer / CEO / System Admin approval → manual transfer reference).
            </span>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                placeholder="Search entry #, participant, payment ref, trip ref..."
                value={entrySearch}
                onChange={(e) => {
                  setEntrySearch(e.target.value);
                  setEntryPage(1);
                }}
                className="w-full text-xs outline-none"
              />
            </div>
            <select
              value={entryTypeFilter}
              onChange={(e) => {
                setEntryTypeFilter(e.target.value as 'ALL' | 'PASSENGER' | 'DRIVER');
                setEntryPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="ALL">All Types</option>
              <option value="PASSENGER">Passengers</option>
              <option value="DRIVER">Drivers</option>
            </select>
            <select
              value={entryStatusFilter}
              onChange={(e) => {
                setEntryStatusFilter(e.target.value as 'ALL' | CampaignEntryStatus);
                setEntryPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="ALL">All Statuses</option>
              <option value="VALID">VALID</option>
              <option value="INVALIDATED">INVALIDATED</option>
              <option value="SELECTED">SELECTED</option>
              <option value="WINNER_CONFIRMED">WINNER_CONFIRMED</option>
              <option value="NOT_SELECTED">NOT_SELECTED</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Entry #</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Participant</th>
                  <th className="px-4 py-3">Source Ref</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Issued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No matching entries found.
                    </td>
                  </tr>
                ) : (
                  entries.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {e.publicEntryNumber}
                      </td>
                      <td className="px-4 py-3 font-semibold">{e.participantType}</td>
                      <td className="px-4 py-3">
                        {e.participantType === 'PASSENGER'
                          ? `${e.passenger?.fullName ?? 'Unknown'} (${
                              e.passenger?.phone
                                ? e.passenger.phone.startsWith('+')
                                  ? e.passenger.phone
                                  : `+251${e.passenger.phone}`
                                : '-'
                            })`
                          : `${e.driver?.fullName ?? 'Unknown'} (${e.driver?.driverCode ?? ''})`}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {e.paymentReference || e.tripReference || '-'}
                        {e.seatNumber ? ` · Seat #${e.seatNumber}` : ''}
                        {e.routeReference ? ` · ${e.routeReference}` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-bold">
                          {e.status}
                        </span>
                        {e.invalidationReason && (
                          <div className="mt-1 text-[10px] text-rose-600">
                            {e.invalidationReason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatAddisDate(e.issuedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={entryPage <= 1}
              onClick={() => setEntryPage((p) => Math.max(1, p - 1))}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-semibold text-slate-600">
              Page {entryPage} of {entryTotalPages}
            </span>
            <button
              type="button"
              disabled={entryPage >= entryTotalPages}
              onClick={() => setEntryPage((p) => p + 1)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Subtab 3: Draws & Winners */}
      {subTab === 'draws' && selectedCampaign && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-600">
              Campaign <strong>{selectedCampaign.code}</strong> status:{' '}
              <strong>{selectedCampaign.status}</strong>. Only <strong>CLOSED</strong>{' '}
              campaigns can reconcile and freeze separate Passenger &amp; Driver draw pools.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-bold text-slate-600">
                Reserves:
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={reserveCount}
                  onChange={(e) => setReserveCount(e.target.value)}
                  className="ml-1.5 w-14 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                />
              </label>
              <button
                type="button"
                disabled={busy || selectedCampaign.status !== 'CLOSED'}
                onClick={() =>
                  void runAction('Entries reconciled.', () =>
                    adminApiRequest(`/admin/campaigns/${selectedCampaign.id}/reconcile`, {
                      method: 'POST',
                    }),
                  )
                }
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold disabled:opacity-40"
              >
                Reconcile
              </button>
              <button
                type="button"
                disabled={busy || selectedCampaign.status !== 'CLOSED'}
                onClick={() =>
                  void runAction('Passenger pool frozen.', () =>
                    adminApiRequest(`/admin/campaigns/${selectedCampaign.id}/freeze`, {
                      method: 'POST',
                      body: JSON.stringify({
                        participantType: 'PASSENGER',
                        reserveCount: Number(reserveCount) || 2,
                      }),
                    }),
                  )
                }
                className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
              >
                Freeze Passenger Pool
              </button>
              <button
                type="button"
                disabled={busy || selectedCampaign.status !== 'CLOSED'}
                onClick={() =>
                  void runAction('Driver pool frozen.', () =>
                    adminApiRequest(`/admin/campaigns/${selectedCampaign.id}/freeze`, {
                      method: 'POST',
                      body: JSON.stringify({
                        participantType: 'DRIVER',
                        reserveCount: Number(reserveCount) || 2,
                      }),
                    }),
                  )
                }
                className="rounded-xl bg-[#0B2239] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
              >
                Freeze Driver Pool
              </button>
            </div>
          </div>

          {selectedCampaign.draws.map((draw) => (
            <div
              key={draw.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-[#F59E0B]" />
                    <span className="font-bold text-slate-900">
                      {draw.participantType} Draw ({draw.drawStatus})
                    </span>
                    {!draw.isActiveResult && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold">
                        SUPERSEDED
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    Eligible Pool: <strong>{draw.eligibleEntryCount}</strong> · Method:{' '}
                    <code>{draw.drawMethod}</code> v{draw.drawVersion}
                  </div>
                  <div className="mt-1 break-all font-mono text-[10px] text-slate-500">
                    SHA-256 Frozen Hash: {draw.frozenListHash}
                  </div>
                </div>

                <div className="flex gap-2">
                  {draw.isActiveResult && draw.drawStatus === 'FROZEN' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(`${draw.participantType} draw executed.`, () =>
                          adminApiRequest(`/admin/campaigns/draws/${draw.id}/execute`, {
                            method: 'POST',
                            body: JSON.stringify({}),
                          }),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Gavel className="h-3.5 w-3.5" />
                      Execute Cryptographic Draw
                    </button>
                  )}
                  {draw.isActiveResult &&
                    draw.drawStatus === 'COMPLETED' &&
                    selectedCampaign.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        onClick={() => setRepeatTargetDrawId(draw.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Documented Repeat Draw
                      </button>
                    )}
                </div>
              </div>

              {draw.winners.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  {draw.winners.map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-amber-800">
                            {w.isReserve ? `Reserve #${w.rank - 1}` : 'Primary Winner'}
                          </span>
                          <span className="font-mono font-extrabold text-slate-900">
                            {w.entry.publicEntryNumber}
                          </span>
                        </div>
                        <div className="mt-0.5 text-slate-600">
                          {w.participantType === 'PASSENGER'
                            ? `${w.passenger?.fullName ?? ''} (${
                                w.passenger?.phone
                                  ? w.passenger.phone.startsWith('+')
                                    ? w.passenger.phone
                                    : `+251${w.passenger.phone}`
                                  : ''
                              })`
                            : `${w.driver?.fullName ?? ''} · ${w.driver?.driverCode ?? ''} · ${w.driver?.plateNumber ?? ''}`}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Verification: <strong>{w.verificationStatus}</strong> · Handover:{' '}
                          <strong>{w.awardStatus}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction('Winner marked VERIFIED.', () =>
                              adminApiRequest(`/admin/campaigns/winners/${w.id}/verify`, {
                                method: 'PATCH',
                                body: JSON.stringify({
                                  verificationStatus: 'VERIFIED',
                                  verificationNotes: 'Verified by Super Admin',
                                }),
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Verify
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction('Winner disqualified.', () =>
                              adminApiRequest(`/admin/campaigns/winners/${w.id}/verify`, {
                                method: 'PATCH',
                                body: JSON.stringify({
                                  verificationStatus: 'DISQUALIFIED',
                                  verificationNotes: 'Disqualified during verification review',
                                }),
                              }),
                            )
                          }
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700"
                        >
                          Disqualify
                        </button>
                        {w.verificationStatus === 'VERIFIED' &&
                          w.awardStatus !== 'HANDED_OVER' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction('Prize handover recorded.', () =>
                                  adminApiRequest(
                                    `/admin/campaigns/winners/${w.id}/handover`,
                                    {
                                      method: 'PATCH',
                                      body: JSON.stringify({
                                        awardStatus: 'HANDED_OVER',
                                        handoverNotes: 'Prize handed over cleanly',
                                      }),
                                    },
                                  ),
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#FDB82B] px-2.5 py-1 text-[11px] font-extrabold text-[#2B1D00]"
                            >
                              <Award className="h-3 w-3" /> Hand Over Prize
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Subtab 4: Reports */}
      {subTab === 'reports' && report && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Unique Passengers"
              value={report.passengerParticipationReport.uniquePassengers}
            />
            <StatTile
              label="Passenger Eligible Entries"
              value={report.passengerParticipationReport.totalEntries}
            />
            <StatTile
              label="Unique Drivers"
              value={report.driverParticipationReport.uniqueDrivers}
            />
            <StatTile
              label="Driver Eligible Entries"
              value={report.driverParticipationReport.totalEntries}
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FileText className="h-4 w-4 text-amber-600" />
              Campaign Audit Trail ({report.auditLogs.length})
            </h3>
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto text-xs">
              {report.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">
                      {log.action}
                    </span>{' '}
                    <span className="text-slate-500">· {log.adminEmail}</span>
                    {log.reason && (
                      <div className="text-[11px] text-slate-600">{log.reason}</div>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatAddisDate(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtab 5: Landing Banners (Configurable by Operational Officer & System Admin) */}
      {subTab === 'banners' && (
        <CampaignBannersManager
          lang={lang}
          canManage={canPrepare}
          onNotify={notify}
        />
      )}

      {/* Create / Edit Campaign Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveCampaign}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h2 className="text-lg font-bold text-slate-900">
              {editingDraft ? `Edit Draft: ${editingDraft.code}` : 'Create Campaign'}
            </h2>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Campaign Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                disabled={Boolean(editingDraft)}
                placeholder="Unique Code (e.g. TP2027)"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs disabled:bg-slate-100"
              />
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  Start Date (Ethiopian Calendar)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <EthiopianDatePicker
                    align="left"
                    lang={lang}
                    value={startDate.slice(0, 10)}
                    onChange={(gYmd) =>
                      setStartDate(`${gYmd}T${startDate.slice(11, 16) || '00:00'}`)
                    }
                  />
                  <input
                    required
                    type="time"
                    value={startDate.slice(11, 16) || '00:00'}
                    onChange={(e) =>
                      setStartDate(`${startDate.slice(0, 10)}T${e.target.value || '00:00'}`)
                    }
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  End Date ({previewDurationDays} days · Ethiopian Calendar)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <EthiopianDatePicker
                    align="left"
                    lang={lang}
                    value={endDate.slice(0, 10)}
                    onChange={(gYmd) =>
                      setEndDate(`${gYmd}T${endDate.slice(11, 16) || '23:59'}`)
                    }
                  />
                  <input
                    required
                    type="time"
                    value={endDate.slice(11, 16) || '23:59'}
                    onChange={(e) =>
                      setEndDate(`${endDate.slice(0, 10)}T${e.target.value || '23:59'}`)
                    }
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                  />
                </div>
              </div>
              <input
                required
                placeholder="Passenger Prize Name (e.g. One Car)"
                value={passengerPrizeName}
                onChange={(e) => setPassengerPrizeName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Driver Prize Name (e.g. One Car)"
                value={driverPrizeName}
                onChange={(e) => setDriverPrizeName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Passenger Prize Details"
                value={passengerPrizeDesc}
                onChange={(e) => setPassengerPrizeDesc(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                placeholder="Driver Prize Details"
                value={driverPrizeDesc}
                onChange={(e) => setDriverPrizeDesc(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  Min Trip Duration (seconds)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minTripDurationSec}
                  onChange={(e) => setMinTripDurationSec(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  Min Paid Riders per Qualifying Trip
                </label>
                <input
                  type="number"
                  min={0}
                  value={minTripRiders}
                  onChange={(e) => setMinTripRiders(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <textarea
              placeholder="Campaign description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              placeholder="Terms & conditions"
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              rows={3}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#FDB82B] px-5 py-2 text-xs font-extrabold text-[#2B1D00]"
              >
                Save Campaign
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Legal Authorization Approval Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleApproveSubmit}
            className="w-full max-w-md space-y-3 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Legal &amp; Operational Approval ({approveTarget.code})
            </h2>
            <p className="text-xs text-slate-500">
              Campaigns cannot become active until Ethiopian regulatory, promotional-prize,
              and tax requirements are documented and confirmed.
            </p>
            <input
              required
              placeholder="Authorization Reference #"
              value={approvalRef}
              onChange={(e) => setApprovalRef(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Approving Authority / Officer"
              value={approvingAuthority}
              onChange={(e) => setApprovingAuthority(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              placeholder="Supporting authorization documentation notes"
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <label className="flex items-start gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={legalConfirmed}
                onChange={(e) => setLegalConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Confirm applicable legal, promotional-prize, and tax authorization has been verified.
              </span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={activateNow}
                onChange={(e) => setActivateNow(e.target.checked)}
              />
              <span>Activate immediately if within campaign dates</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !legalConfirmed}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
              >
                Approve Campaign
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Repeat Draw Modal */}
      {repeatTargetDrawId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await runAction('Original draw preserved; new draw pool frozen.', async () => {
                await adminApiRequest(
                  `/admin/campaigns/draws/${repeatTargetDrawId}/repeat`,
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      reason: repeatReason.trim(),
                      authorizationRef: repeatAuthRef.trim(),
                      reserveCount: Number(reserveCount) || 2,
                    }),
                  },
                );
                setRepeatTargetDrawId(null);
                setRepeatReason('');
                setRepeatAuthRef('');
              });
            }}
            className="w-full max-w-md space-y-3 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Documented Repeat Draw
            </h2>
            <p className="text-xs text-slate-500">
              Original draw records remain permanently preserved as SUPERSEDED in audit history.
            </p>
            <input
              required
              placeholder="Authorization Reference"
              value={repeatAuthRef}
              onChange={(e) => setRepeatAuthRef(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              required
              placeholder="Detailed reason (min 10 chars)"
              value={repeatReason}
              onChange={(e) => setRepeatReason(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepeatTargetDrawId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white"
              >
                Supersede &amp; Re-Freeze
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="text-[11px] font-bold text-slate-400 uppercase">{label}</div>
      <div className="mt-1 text-2xl font-extrabold text-slate-900">{value}</div>
    </div>
  );
}
