import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  Car,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import type { AdminPage } from '../../components/admin/Sidebar';
import { adminApiRequest, formatAddisDate, formatEtb } from '../../lib/api';
import {
  formatEthiopianDateYmd,
  formatEthiopianShortYmd,
} from '../../lib/ethiopianCalendar';
import type {
  AdminUser,
  Lang,
  OverviewResponse,
  StaffPermission,
  StaffRole,
} from '../../types';

const WORKSPACE_INFO: Record<
  StaffRole,
  { title: string; subtitle: string; badgeClass: string; badgeText: string }
> = {
  SUPER_ADMIN: {
    title: 'System Administration Dashboard',
    subtitle:
      'Staff access, audit logs & system settings — with live Finance, Operations & Campaign summary reports',
    badgeClass: 'bg-amber-100 text-amber-900',
    badgeText: 'System Admin',
  },
  CEO: {
    title: 'Executive Oversight Dashboard',
    subtitle:
      'Company-wide Finance, Operations, Campaign & Governance reports with executive approval controls',
    badgeClass: 'bg-purple-100 text-purple-900',
    badgeText: 'CEO',
  },
  FINANCE: {
    title: 'Finance & Settlement Dashboard',
    subtitle:
      'Transactions, withdrawals & refund settlement — with Fleet, Campaign & Audit summary reports',
    badgeClass: 'bg-emerald-100 text-emerald-900',
    badgeText: 'Finance Officer',
  },
  OPERATIONS: {
    title: 'Fleet & Operations Dashboard',
    subtitle:
      'Driver verification, campaigns & passengers — with refund request intake & status report',
    badgeClass: 'bg-sky-100 text-sky-900',
    badgeText: 'Operational Officer',
  },
};

export function OverviewPage({
  lang = 'en',
  admin,
  adminRole = 'SUPER_ADMIN',
  permissions = [],
  onNavigateTab,
}: {
  lang?: Lang;
  admin?: AdminUser;
  adminRole?: StaffRole;
  permissions?: StaffPermission[];
  onNavigateTab?: (tab: AdminPage) => void;
}) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Operations quick refund request modal
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundOrderId, setRefundOrderId] = useState('');
  const [refundSeatsText, setRefundSeatsText] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // CEO / System Admin quick campaign approval modal
  const [approveCampaign, setApproveCampaign] = useState<{
    id: string;
    name: string;
    code: string;
  } | null>(null);
  const [approvalRef, setApprovalRef] = useState('');
  const [approvingAuthority, setApprovingAuthority] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [legalConfirmed, setLegalConfirmed] = useState(false);
  const [activateNow, setActivateNow] = useState(true);

  const canViewFinance =
    permissions.includes('FINANCIAL_SUMMARY_VIEW') ||
    adminRole === 'SUPER_ADMIN' ||
    adminRole === 'CEO' ||
    adminRole === 'FINANCE';
  const canApproveCampaigns = permissions.includes('CAMPAIGNS_APPROVE');
  const canApproveRefunds = permissions.includes('REFUNDS_APPROVE');
  const canRequestRefunds = permissions.includes('REFUNDS_REQUEST');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiRequest<OverviewResponse>('/admin/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitQuickRefund(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setActionBusy(true);
    try {
      const seatNumbers = refundSeatsText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      await adminApiRequest('/admin/refund-requests', {
        method: 'POST',
        body: JSON.stringify({
          merchOrderId: refundOrderId.trim(),
          seatNumbers: seatNumbers.length > 0 ? seatNumbers : undefined,
          reason: refundReason.trim(),
        }),
      });
      setRefundOrderId('');
      setRefundSeatsText('');
      setRefundReason('');
      setRefundModalOpen(false);
      setNotice('Refund request submitted for Finance Officer / CEO review.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit refund request');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleQuickApproveCampaign(e: FormEvent) {
    e.preventDefault();
    if (!approveCampaign) return;
    setError(null);
    setNotice(null);
    setActionBusy(true);
    try {
      await adminApiRequest(`/admin/campaigns/${approveCampaign.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approvalReference: approvalRef.trim(),
          approvingAuthority: approvingAuthority.trim(),
          approvalNotes: approvalNotes.trim() || undefined,
          legalAuthorizationConfirmed: legalConfirmed,
          activateImmediately: activateNow,
        }),
      });
      setNotice(`Campaign ${approveCampaign.code} approved successfully.`);
      setApproveCampaign(null);
      setApprovalRef('');
      setApprovingAuthority('');
      setApprovalNotes('');
      setLegalConfirmed(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Campaign approval failed');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleQuickApproveRefund(id: string, orderRef: string) {
    const note = window.prompt(
      `Approve refund request for ${orderRef}? Optional review note:`,
      'Approved via executive dashboard',
    );
    if (note === null) return;
    setError(null);
    setNotice(null);
    setActionBusy(true);
    try {
      await adminApiRequest(`/admin/refund-requests/${id}/approve`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewNote: note.trim() || undefined }),
      });
      setNotice(
        `Refund request ${orderRef} approved. Finance Officer will complete manual passenger transfer.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund approval failed');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleQuickRejectRefund(id: string, orderRef: string) {
    const note = window.prompt(
      `Enter rejection reason for refund ${orderRef} (min 3 characters):`,
    );
    if (note === null) return;
    if (note.trim().length < 3) {
      setError('Enter a rejection note of at least 3 characters.');
      return;
    }
    setError(null);
    setNotice(null);
    setActionBusy(true);
    try {
      await adminApiRequest(`/admin/refund-requests/${id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewNote: note.trim() }),
      });
      setNotice(`Refund request ${orderRef} rejected.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund rejection failed');
    } finally {
      setActionBusy(false);
    }
  }

  const workspace = WORKSPACE_INFO[adminRole] ?? WORKSPACE_INFO.SUPER_ADMIN;
  const maxDayMetric =
    data?.dailyRevenue.reduce(
      (m, d) => Math.max(m, canViewFinance ? d.amount : d.count),
      0,
    ) || 1;

  const fleet = data?.reports?.fleet;
  const campaigns = data?.reports?.campaigns;
  const refunds = data?.reports?.refunds;
  const governance = data?.reports?.governance;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">
              {workspace.title}
            </h1>
            <span
              className={`rounded-full px-3 py-0.5 text-xs font-bold ${workspace.badgeClass}`}
            >
              {workspace.badgeText}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{workspace.subtitle}</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {data && (
        <>
          {canViewFinance && data.stats.commissionConfigured === false && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Platform commission agreement is not configured yet. Live AddisPay checkouts remain blocked until System Admin configures commission shares in Settings.
              </span>
            </div>
          )}

          {/* Top KPIs tailored to each role */}
          {adminRole === 'OPERATIONS' ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                icon={Users}
                label="Drivers Queue"
                value={String(data.stats.totalDrivers)}
                sub={`${data.stats.verifiedDrivers} verified · ${data.stats.pendingDrivers ?? 0} pending · ${data.stats.suspendedDrivers ?? 0} suspended`}
                accent="bg-sky-100 text-sky-800"
              />
              <KpiCard
                icon={Car}
                label="Active & Total Trips"
                value={String(data.stats.activeTrips)}
                sub={`${data.stats.totalTrips} total trips · ${data.stats.totalRoutes} routes`}
                accent="bg-emerald-100 text-emerald-700"
              />
              <KpiCard
                icon={Trophy}
                label="Campaigns"
                value={`${campaigns?.activeCount ?? 0} Active`}
                sub={`${campaigns?.draftCount ?? 0} draft · ${campaigns?.pendingApprovalCount ?? 0} awaiting approval`}
                accent="bg-amber-100 text-amber-800"
              />
              <KpiCard
                icon={ClipboardCheck}
                label="Passengers & Refunds"
                value={String(data.stats.totalPassengers ?? 0)}
                sub={`${refunds?.pendingCount ?? 0} pending refund requests`}
                accent="bg-purple-100 text-purple-700"
              />
            </div>
          ) : adminRole === 'FINANCE' ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                icon={Banknote}
                label="Pending Withdrawals"
                value={String(data.stats.pendingWithdrawals ?? 0)}
                sub={`${formatEtb(data.stats.pendingWithdrawalAmount ?? 0)} Birr awaiting payout`}
                accent="bg-amber-100 text-amber-800"
              />
              <KpiCard
                icon={RotateCcw}
                label="Refund Queue"
                value={String(data.stats.pendingRefundRequests ?? 0)}
                sub={`${refunds?.pendingCount ?? 0} awaiting approval · ${refunds?.approvedCount ?? 0} awaiting manual ref`}
                accent="bg-rose-100 text-rose-700"
              />
              <KpiCard
                icon={Wallet}
                label="Gross Fares & Commission"
                value={`${formatEtb(data.stats.grossVolume ?? 0)} Birr`}
                sub={`AP ${formatEtb(data.stats.addispayShareTotal ?? 0)} · TP ${formatEtb(data.stats.tarifpayShareTotal ?? 0)} Birr`}
                accent="bg-emerald-100 text-emerald-700"
              />
              <KpiCard
                icon={ShieldCheck}
                label="Driver Wallet Liability"
                value={`${formatEtb(data.stats.totalDriverBalances ?? 0)} Birr`}
                sub={`${formatEtb(data.stats.totalWithdrawn ?? 0)} Birr settled to date`}
                accent="bg-purple-100 text-purple-700"
              />
            </div>
          ) : adminRole === 'CEO' ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                icon={ClipboardCheck}
                label="Executive Approvals"
                value={String(
                  (data.stats.pendingCampaignApprovals ?? 0) +
                    (refunds?.pendingCount ?? 0),
                )}
                sub={`${data.stats.pendingCampaignApprovals ?? 0} campaigns · ${refunds?.pendingCount ?? 0} refunds pending`}
                accent="bg-purple-100 text-purple-800"
              />
              <KpiCard
                icon={Banknote}
                label="Gross Fare Revenue"
                value={`${formatEtb(data.stats.grossVolume ?? 0)} Birr`}
                sub={`TarifPay ${formatEtb(data.stats.tarifpayShareTotal ?? 0)} · AddisPay ${formatEtb(data.stats.addispayShareTotal ?? 0)}`}
                accent="bg-emerald-100 text-emerald-700"
              />
              <KpiCard
                icon={Car}
                label="Fleet & Live Trips"
                value={`${data.stats.verifiedDrivers} / ${data.stats.totalDrivers}`}
                sub={`${data.stats.activeTrips} live trips · ${data.stats.totalTrips} total`}
                accent="bg-sky-100 text-sky-700"
              />
              <KpiCard
                icon={Wallet}
                label="Wallet Pool & Payouts"
                value={`${formatEtb(data.stats.totalDriverBalances ?? 0)} Birr`}
                sub={`${data.stats.pendingWithdrawals ?? 0} pending · ${formatEtb(data.stats.totalWithdrawn ?? 0)} settled`}
                accent="bg-amber-100 text-amber-800"
              />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                icon={ShieldCheck}
                label="Staff & Governance"
                value={`${governance?.activeStaffCount ?? 1} / ${governance?.totalStaffCount ?? 1}`}
                sub="Active TarifPay staff accounts"
                accent="bg-amber-100 text-amber-800"
              />
              <KpiCard
                icon={Banknote}
                label="Finance Summary"
                value={`${formatEtb(data.stats.grossVolume ?? 0)} Birr`}
                sub={`Comm ${formatEtb(data.stats.totalCommission ?? 0)} · ${data.stats.pendingWithdrawals ?? 0} payouts open`}
                accent="bg-emerald-100 text-emerald-700"
              />
              <KpiCard
                icon={Users}
                label="Fleet Summary"
                value={`${data.stats.verifiedDrivers} / ${data.stats.totalDrivers}`}
                sub={`${data.stats.activeTrips} live trips · ${data.stats.totalRoutes} routes`}
                accent="bg-sky-100 text-sky-700"
              />
              <KpiCard
                icon={Trophy}
                label="Campaign Summary"
                value={`${campaigns?.activeCount ?? 0} Active`}
                sub={`${campaigns?.totalValidEntries ?? 0} valid entries · ${campaigns?.pendingApprovalCount ?? 0} pending`}
                accent="bg-purple-100 text-purple-700"
              />
            </div>
          )}

          {/* Primary Chart + Recent Activity */}
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {canViewFinance
                      ? '7-Day Fare Revenue (ETB)'
                      : '7-Day Completed Fares (Count)'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {canViewFinance
                      ? 'Daily fare collections'
                      : 'Daily paid passenger seats'}
                  </p>
                </div>
                <Activity className="h-5 w-5 text-[#FDB82B]" />
              </div>

              <div className="flex h-52 items-end gap-3 pt-4">
                {data.dailyRevenue.map((d) => {
                  const metricValue = canViewFinance ? d.amount : d.count;
                  const heightPct = Math.max(
                    6,
                    Math.round((metricValue / maxDayMetric) * 100),
                  );
                  return (
                    <div
                      key={d.date}
                      className="flex flex-1 flex-col items-center gap-2"
                    >
                      <div className="text-[11px] font-bold text-slate-600">
                        {canViewFinance
                          ? d.amount > 0
                            ? formatEtb(d.amount)
                            : '0'
                          : String(d.count)}
                      </div>
                      <div className="flex h-36 w-full items-end rounded-xl bg-slate-100 p-1">
                        <div
                          className="w-full rounded-lg bg-[#FDB82B] transition-all"
                          style={{ height: `${heightPct}%` }}
                          title={`${formatEthiopianDateYmd(d.date, lang)}: ${
                            canViewFinance
                              ? `${formatEtb(d.amount)} Birr (${d.count} fares)`
                              : `${d.count} paid fares`
                          }`}
                        />
                      </div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {formatEthiopianShortYmd(d.date, lang)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  {canViewFinance ? 'Recent Transactions' : 'Recent Fleet Fares'}
                </h2>
                {adminRole === 'FINANCE' && onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('transactions')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                  >
                    Open Ledger <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
              {data.recentTransactions.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  No activity yet
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentTransactions.slice(0, 6).map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between py-2.5 text-sm"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-semibold text-slate-800">
                          {tx.driver?.fullName ?? 'Driver'}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            · {tx.type === 'WITHDRAWAL' ? 'Withdraw' : tx.type === 'REFUND' ? 'Refund' : `Seat ${tx.seatNumber ?? '-'}`}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatAddisDate(tx.createdAt, lang)}
                        </div>
                      </div>
                      <div
                        className={`shrink-0 font-bold ${
                          tx.type === 'WITHDRAWAL' || tx.type === 'REFUND'
                            ? 'text-rose-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {tx.type === 'WITHDRAWAL' ? '−' : tx.type === 'REFUND' ? '' : '+'}
                        {formatEtb(tx.amount)} Birr
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Cross-Department Short Reports (Tasks owned by other staff roles) */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Operations / Fleet Short Report — shown to System Admin, CEO, Finance Officer */}
            {adminRole !== 'OPERATIONS' && fleet && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Car className="h-4 w-4 text-sky-600" />
                      <span>Operations &amp; Fleet Report</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Managed by Operational Officer
                    </p>
                  </div>
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                    {fleet.activeTrips} Live Trips
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                  <MiniStat label="Verified Drivers" value={String(fleet.verifiedDrivers)} />
                  <MiniStat label="Pending Drivers" value={String(fleet.pendingDrivers)} />
                  <MiniStat label="Suspended" value={String(fleet.suspendedDrivers)} />
                  <MiniStat label="Passengers" value={String(fleet.totalPassengers)} />
                </div>
                <div className="mt-3 text-xs text-slate-500">
                  Routes configured: <strong className="text-slate-800">{fleet.totalRoutes}</strong> · Total recorded trips: <strong className="text-slate-800">{fleet.totalTrips}</strong>
                </div>
              </div>
            )}

            {/* Finance Short Report — shown to System Admin & CEO */}
            {(adminRole === 'SUPER_ADMIN' || adminRole === 'CEO') && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Wallet className="h-4 w-4 text-emerald-600" />
                      <span>Finance &amp; Settlement Report</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Managed by Finance Officer
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    {data.stats.commissionConfigured ? 'Commission Set' : 'Unconfigured'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                  <MiniStat label="Gross Fares" value={`${formatEtb(data.stats.grossVolume ?? 0)}`} />
                  <MiniStat label="AddisPay Share" value={`${formatEtb(data.stats.addispayShareTotal ?? 0)}`} />
                  <MiniStat label="TarifPay Share" value={`${formatEtb(data.stats.tarifpayShareTotal ?? 0)}`} />
                  <MiniStat label="Pending Payouts" value={String(data.stats.pendingWithdrawals ?? 0)} />
                </div>
                <div className="mt-3 text-xs text-slate-500">
                  Wallet liability: <strong className="text-slate-800">{formatEtb(data.stats.totalDriverBalances ?? 0)} Birr</strong> · Settled withdrawals: <strong className="text-slate-800">{formatEtb(data.stats.totalWithdrawn ?? 0)} Birr</strong>
                </div>
              </div>
            )}

            {/* Campaigns & Lottery Short Report — shown to System Admin, CEO, Finance Officer */}
            {adminRole !== 'OPERATIONS' && campaigns && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Trophy className="h-4 w-4 text-amber-600" />
                      <span>Campaigns &amp; Lottery Report</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Prepared by Operational Officer
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    {campaigns.totalValidEntries} Valid Entries
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2 text-xs">
                  <MiniStat label="Active" value={String(campaigns.activeCount)} />
                  <MiniStat label="Pending Approval" value={String(campaigns.pendingApprovalCount)} />
                  <MiniStat label="Draft" value={String(campaigns.draftCount)} />
                  <MiniStat label="Closed" value={String(campaigns.closedCount)} />
                </div>

                {campaigns.items.length > 0 && (
                  <div className="mt-3 divide-y divide-slate-100 text-xs">
                    {campaigns.items.slice(0, 4).map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-800">
                            {c.name} <span className="font-mono text-[11px] text-slate-500">({c.code})</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.entriesCount} entries · Prizes: {c.passengerPrize ?? 'Car'} / {c.driverPrize ?? 'Car'}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {c.status}
                          </span>
                          {c.status === 'PENDING_APPROVAL' && canApproveCampaigns && (
                            <button
                              type="button"
                              onClick={() =>
                                setApproveCampaign({ id: c.id, name: c.name, code: c.code })
                              }
                              className="rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-purple-700"
                            >
                              Approve
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Refund Requests Report — shown to System Admin, CEO, and Operational Officer (Finance owns Refunds tab) */}
            {adminRole !== 'FINANCE' && refunds && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <RotateCcw className="h-4 w-4 text-rose-600" />
                      <span>Refund Requests Report</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {adminRole === 'OPERATIONS'
                        ? 'Submit refund requests for Finance Officer / CEO review'
                        : 'Two-step refunds settled by Finance Officer'}
                    </p>
                  </div>
                  {canRequestRefunds && (
                    <button
                      type="button"
                      onClick={() => setRefundModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FDB82B] px-2.5 py-1.5 text-[11px] font-extrabold text-[#2B1D00] hover:bg-[#f0aa1e]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Submit Refund Request
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <MiniStat label="Pending Review" value={String(refunds.pendingCount)} />
                  <MiniStat label="Approved (Payout)" value={String(refunds.approvedCount)} />
                  <MiniStat label="Completed" value={String(refunds.completedCount)} />
                </div>

                {refunds.recentItems.length === 0 ? (
                  <p className="mt-4 text-center text-xs text-slate-400">
                    No refund requests recorded
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100 text-xs">
                    {refunds.recentItems.slice(0, 4).map((r) => {
                      const canAct =
                        canApproveRefunds &&
                        r.status === 'PENDING' &&
                        Boolean(admin?.id) &&
                        r.requestedById !== admin?.id;
                      return (
                        <div key={r.id} className="flex items-center justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800">
                              <span className="font-mono">{r.merchOrderId}</span> · {formatEtb(r.grossAmount)} Birr
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {r.driverName} · By {r.requestedByName}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              {r.status}
                            </span>
                            {canAct && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() =>
                                    void handleQuickApproveRefund(r.id, r.merchOrderId)
                                  }
                                  className="rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() =>
                                    void handleQuickRejectRefund(r.id, r.merchOrderId)
                                  }
                                  className="inline-flex items-center rounded-md bg-rose-50 px-1.5 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                                >
                                  <XCircle className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Governance & Audit Highlights — shown as Short Report on CEO & Finance Dashboards (System Admin owns full Audit Logs tab) */}
            {(adminRole === 'CEO' || adminRole === 'FINANCE') && governance && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <FileText className="h-4 w-4 text-slate-600" />
                      <span>Recent Security &amp; Audit Report</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Read-only audit feed · {governance.activeStaffCount} active staff accounts
                    </p>
                  </div>
                </div>
                {governance.recentAuditLogs.length === 0 ? (
                  <p className="mt-4 text-center text-xs text-slate-400">
                    No recent audit logs
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100 text-xs">
                    {governance.recentAuditLogs.slice(0, 5).map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <div className="truncate font-mono font-semibold text-slate-800">
                            {log.action}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {log.actorType} {log.actorId ? `· ${log.actorId}` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            log.status === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Operations Quick Refund Submission Modal */}
      {refundModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={submitQuickRefund}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Submit Refund Request
              </h2>
              <button
                type="button"
                onClick={() => setRefundModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Payment Order Reference (merchOrderId or gateway ref) *
                </label>
                <input
                  required
                  value={refundOrderId}
                  onChange={(e) => setRefundOrderId(e.target.value)}
                  placeholder="AP179..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Seat Numbers (optional, e.g. 2,3 or blank for full)
                </label>
                <input
                  value={refundSeatsText}
                  onChange={(e) => setRefundSeatsText(e.target.value)}
                  placeholder="Leave blank for full order"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Reason *
                </label>
                <input
                  required
                  minLength={5}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Duplicate charge or cancelled departure"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="rounded-xl bg-[#0B2239] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {actionBusy ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CEO / System Admin Quick Legal Campaign Approval Modal */}
      {approveCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleQuickApproveCampaign}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Approve Campaign: {approveCampaign.code}
              </h2>
              <button
                type="button"
                onClick={() => setApproveCampaign(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Legal Authorization Reference *
                </label>
                <input
                  required
                  value={approvalRef}
                  onChange={(e) => setApprovalRef(e.target.value)}
                  placeholder="Permit / Authorization number"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Approving Authority *
                </label>
                <input
                  required
                  value={approvingAuthority}
                  onChange={(e) => setApprovingAuthority(e.target.value)}
                  placeholder="National Lottery Administration / Tax Authority"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Notes (Optional)
                </label>
                <input
                  value={approvalNotes}
                  onChange={(e) => setApprovalNotes(e.target.value)}
                  placeholder="Regulatory compliance notes"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
              <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <input
                  type="checkbox"
                  required
                  checked={legalConfirmed}
                  onChange={(e) => setLegalConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm Ethiopian promotional-prize, tax, and legal authorization requirements have been verified.
                </span>
              </label>
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={activateNow}
                  onChange={(e) => setActivateNow(e.target.checked)}
                />
                <span>Activate immediately if within campaign dates</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveCampaign(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-60"
              >
                {actionBusy ? 'Approving...' : 'Approve Campaign'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      <div className="text-[10px] font-bold text-slate-500 uppercase">{label}</div>
      <div className="mt-0.5 text-sm font-extrabold text-slate-900">{value}</div>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  sub: string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
          {label}
        </span>
        <span className={`rounded-xl p-2 ${accent}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
      </div>
      <div className="mt-3 text-2xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{sub}</div>
    </div>
  );
}
