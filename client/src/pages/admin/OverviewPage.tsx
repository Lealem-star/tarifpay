import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  Car,
  ClipboardCheck,
  FileText,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { toast } from '../../components/ToastProvider';
import { CampaignHistorySection } from '../../components/admin/CampaignHistorySection';
import { DriverHistorySection } from '../../components/admin/DriverHistorySection';
import { MoneySettingsHistorySection } from '../../components/admin/MoneySettingsHistorySection';
import { RefundsHistorySection } from '../../components/admin/RefundsHistorySection';
import { RouteHistorySection } from '../../components/admin/RouteHistorySection';
import { StaffHistorySection } from '../../components/admin/StaffHistorySection';
import { SystemSettingsHistorySection } from '../../components/admin/SystemSettingsHistorySection';
import { WithdrawalsHistorySection } from '../../components/admin/WithdrawalsHistorySection';
import type { AdminPage } from '../../components/admin/Sidebar';
import { formatAddisDate, formatEtb } from '../../lib/api';
import {
  formatEthiopianDateYmd,
  formatEthiopianShortYmd,
} from '../../lib/ethiopianCalendar';
import {
  useApproveAdminCampaignMutation,
  useApproveRefundRequestMutation,
  useCreateRefundRequestMutation,
  useGetAdminOverviewQuery,
  useRejectRefundRequestMutation,
} from '../../store/api/tarifpayApi';
import type {
  AdminUser,
  Lang,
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
      'Staff governance, audit trails, system health & integrations — with compact platform summaries',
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
      'Withdrawals, refunds, commission controls & financial ledger — with Fleet, Campaign & Audit reports',
    badgeClass: 'bg-emerald-100 text-emerald-900',
    badgeText: 'Finance Officer',
  },
  OPERATIONS: {
    title: 'Fleet & Operations Dashboard',
    subtitle:
      'Driver verification queue, live trips, campaigns & passengers — with refund request intake',
    badgeClass: 'bg-sky-100 text-sky-900',
    badgeText: 'Operational Officer',
  },
};

const ROLE_NAMES: Record<StaffRole, string> = {
  SUPER_ADMIN: 'System Admin',
  CEO: 'CEO',
  OPERATIONS: 'Operational Officer',
  FINANCE: 'Finance Officer',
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
  const {
    data,
    isFetching: loading,
    error: queryError,
    refetch,
  } = useGetAdminOverviewQuery();
  const [actionBusy, setActionBusy] = useState(false);

  const [createRefund] = useCreateRefundRequestMutation();
  const [approveCampaignMut] = useApproveAdminCampaignMutation();
  const [approveRefundMut] = useApproveRefundRequestMutation();
  const [rejectRefundMut] = useRejectRefundRequestMutation();

  const error =
    queryError && 'message' in queryError
      ? queryError.message
      : queryError
        ? 'Failed to load overview'
        : null;

  // Operations quick refund request modal
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundOrderId, setRefundOrderId] = useState('');
  const [refundSeatsText, setRefundSeatsText] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // CEO quick legal campaign approval modal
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
  const [staffHistoryOpen, setStaffHistoryOpen] = useState(false);
  const [moneyHistoryOpen, setMoneyHistoryOpen] = useState(false);
  const [systemHistoryOpen, setSystemHistoryOpen] = useState(false);
  const [driversHistoryOpen, setDriversHistoryOpen] = useState(false);
  const [routesHistoryOpen, setRoutesHistoryOpen] = useState(false);
  const [campaignsHistoryOpen, setCampaignsHistoryOpen] = useState(false);
  const [withdrawalsHistoryOpen, setWithdrawalsHistoryOpen] = useState(false);
  const [refundsHistoryOpen, setRefundsHistoryOpen] = useState(false);

  const isFinanceOrCeo = adminRole === 'FINANCE' || adminRole === 'CEO';
  const showRevenueMetric =
    isFinanceOrCeo && permissions.includes('FINANCIAL_SUMMARY_VIEW');
  const canApproveCampaigns =
    adminRole === 'CEO' && permissions.includes('CAMPAIGNS_APPROVE');
  const canApproveRefunds =
    (adminRole === 'CEO' || adminRole === 'FINANCE') &&
    permissions.includes('REFUNDS_APPROVE');
  const canRequestRefunds =
    adminRole === 'OPERATIONS' && permissions.includes('REFUNDS_REQUEST');

  async function submitQuickRefund(e: FormEvent) {
    e.preventDefault();
    setActionBusy(true);
    try {
      const seatNumbers = refundSeatsText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      await createRefund({
        merchOrderId: refundOrderId.trim(),
        seatNumbers: seatNumbers.length > 0 ? seatNumbers : undefined,
        reason: refundReason.trim(),
      }).unwrap();
      setRefundOrderId('');
      setRefundSeatsText('');
      setRefundReason('');
      setRefundModalOpen(false);
      toast.success('Refund request submitted for Finance Officer / CEO review.');
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not submit refund request',
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleQuickApproveCampaign(e: FormEvent) {
    e.preventDefault();
    if (!approveCampaign) return;
    setActionBusy(true);
    try {
      await approveCampaignMut({
        campaignId: approveCampaign.id,
        body: {
          approvalReference: approvalRef.trim(),
          approvingAuthority: approvingAuthority.trim(),
          approvalNotes: approvalNotes.trim() || undefined,
          legalAuthorizationConfirmed: legalConfirmed,
          activateImmediately: activateNow,
        },
      }).unwrap();
      toast.success(`Campaign ${approveCampaign.code} approved successfully.`);
      setApproveCampaign(null);
      setApprovalRef('');
      setApprovingAuthority('');
      setApprovalNotes('');
      setLegalConfirmed(false);
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Campaign approval failed',
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleQuickApproveRefund(id: string, orderRef: string) {
    const note = window.prompt(
      `Approve refund request for ${orderRef}? Optional review note:`,
      'Approved via dashboard',
    );
    if (note === null) return;
    setActionBusy(true);
    try {
      await approveRefundMut({
        id,
        reviewNote: note.trim() || undefined,
      }).unwrap();
      toast.success(
        `Refund request ${orderRef} approved. Finance Officer will complete manual passenger transfer.`,
      );
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Refund approval failed',
      );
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
      toast.warning('Enter a rejection note of at least 3 characters.');
      return;
    }
    setActionBusy(true);
    try {
      await rejectRefundMut({ id, reviewNote: note.trim() }).unwrap();
      toast.info(`Refund request ${orderRef} rejected.`);
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Refund rejection failed',
      );
    } finally {
      setActionBusy(false);
    }
  }

  const workspace = WORKSPACE_INFO[adminRole] ?? WORKSPACE_INFO.SUPER_ADMIN;
  const maxDayMetric =
    data?.dailyRevenue.reduce(
      (m, d) => Math.max(m, showRevenueMetric ? d.amount : d.count),
      0,
    ) || 1;

  const fleet = data?.reports?.fleet;
  const finance = data?.reports?.finance;
  const campaigns = data?.reports?.campaigns;
  const refunds = data?.reports?.refunds;
  const governance = data?.reports?.governance;
  const system = data?.reports?.system;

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
          onClick={() => void refetch()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && !data && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Alerts scoped strictly to the responsible roles */}
          {isFinanceOrCeo && data.stats.commissionConfigured === false && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Platform commission rate is not configured yet. Live AddisPay checkouts remain blocked until Finance Officer saves the rate in Settings.
                </span>
              </span>
              {adminRole === 'FINANCE' && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('settings')}
                  className="rounded-lg bg-amber-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-800"
                >
                  Configure Commission
                </button>
              )}
            </div>
          )}

          {adminRole === 'SUPER_ADMIN' && system?.maintenanceMode && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Maintenance Mode is currently enabled. Public/passenger operations are paused until disabled in System Settings.
                </span>
              </span>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('settings')}
                  className="rounded-lg bg-[#0B2239] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
                >
                  Open System Settings
                </button>
              )}
            </div>
          )}

          {/* Priority Executive Approvals Strip for CEO */}
          {adminRole === 'CEO' &&
            ((data.stats.pendingCampaignApprovals ?? 0) > 0 ||
              (refunds?.pendingCount ?? 0) > 0) && (
              <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-purple-700" />
                    <span className="text-xs font-extrabold tracking-wide text-purple-950 uppercase">
                      Action Required — Executive Sign-Offs
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-purple-800">
                    {data.stats.pendingCampaignApprovals ?? 0} campaign(s) ·{' '}
                    {refunds?.pendingCount ?? 0} refund request(s)
                  </span>
                </div>
              </div>
            )}

          {/* Top 4 Role-Specific KPI Cards */}
          {adminRole === 'OPERATIONS' ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                icon={Users}
                label="Pending Verifications"
                value={String(data.stats.pendingDrivers ?? 0)}
                sub={`${data.stats.verifiedDrivers} verified · ${data.stats.suspendedDrivers ?? 0} suspended`}
                accent={
                  (data.stats.pendingDrivers ?? 0) > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-sky-100 text-sky-800'
                }
                onClick={onNavigateTab ? () => onNavigateTab('drivers') : undefined}
              />
              <KpiCard
                icon={Car}
                label="Live Trips & Routes"
                value={String(data.stats.activeTrips)}
                sub={`${data.stats.totalTrips} total trips · ${data.stats.totalRoutes} routes`}
                accent="bg-emerald-100 text-emerald-700"
              />
              <KpiCard
                icon={Trophy}
                label="Campaigns & Banners"
                value={`${campaigns?.activeCount ?? 0} Active`}
                sub={`${campaigns?.draftCount ?? 0} draft · ${campaigns?.pendingApprovalCount ?? 0} awaiting · ${campaigns?.activeBannersCount ?? 0} banners`}
                accent="bg-amber-100 text-amber-800"
                onClick={onNavigateTab ? () => onNavigateTab('campaigns') : undefined}
              />
              <KpiCard
                icon={ClipboardCheck}
                label="Registered Passengers"
                value={String(data.stats.totalPassengers ?? 0)}
                sub={`${campaigns?.totalValidEntries ?? 0} valid lottery entries`}
                accent="bg-purple-100 text-purple-700"
                onClick={onNavigateTab ? () => onNavigateTab('users') : undefined}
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
                onClick={onNavigateTab ? () => onNavigateTab('withdrawals') : undefined}
              />
              <KpiCard
                icon={RotateCcw}
                label="Refund Settlement Queue"
                value={String(data.stats.pendingRefundRequests ?? 0)}
                sub={`${refunds?.pendingCount ?? 0} awaiting approval · ${refunds?.approvedCount ?? 0} awaiting transfer ref`}
                accent="bg-rose-100 text-rose-700"
                onClick={onNavigateTab ? () => onNavigateTab('refunds') : undefined}
              />
              <KpiCard
                icon={Wallet}
                label="Gross Fares & Fee"
                value={`${formatEtb(data.stats.grossVolume ?? 0)} Birr`}
                sub={`Driver Net ${formatEtb(data.stats.driverNetVolume ?? 0)} · TarifPay ${formatEtb(data.stats.totalCommission ?? 0)} Birr`}
                accent="bg-emerald-100 text-emerald-700"
                onClick={onNavigateTab ? () => onNavigateTab('transactions') : undefined}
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
                sub={`Driver Net ${formatEtb(data.stats.driverNetVolume ?? 0)} · TarifPay ${formatEtb(data.stats.totalCommission ?? 0)} Birr`}
                accent="bg-emerald-100 text-emerald-700"
              />
              <KpiCard
                icon={Car}
                label="Fleet & Live Trips"
                value={`${data.stats.verifiedDrivers} / ${data.stats.totalDrivers}`}
                sub={`${data.stats.activeTrips} live trips · ${data.stats.pendingDrivers ?? 0} pending review`}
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
                label="Staff Accounts"
                value={`${governance?.activeStaffCount ?? data.stats.activeStaffCount ?? 1} / ${governance?.totalStaffCount ?? data.stats.activeStaffCount ?? 1}`}
                sub="Active staff members with portal access"
                accent="bg-amber-100 text-amber-800"
                onClick={onNavigateTab ? () => onNavigateTab('users') : undefined}
              />
              <KpiCard
                icon={FileText}
                label="Audit Events (24h)"
                value={String(data.stats.auditEvents24h ?? governance?.auditEvents24h ?? 0)}
                sub={`${data.stats.auditFailures24h ?? governance?.auditFailures24h ?? 0} failed or warning events`}
                accent={
                  (data.stats.auditFailures24h ?? 0) > 0
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-sky-100 text-sky-700'
                }
                onClick={onNavigateTab ? () => onNavigateTab('audit-logs') : undefined}
              />
              <KpiCard
                icon={Server}
                label="System Status"
                value={system?.maintenanceMode ? 'Maintenance' : 'Operational'}
                sub={`DB ${system?.dbHealthy === false ? 'Degraded' : 'Healthy'} · MFA ${system?.requireMfaForStaff ? 'Required' : 'Optional'}`}
                accent={
                  system?.maintenanceMode || system?.dbHealthy === false
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
                }
                onClick={onNavigateTab ? () => onNavigateTab('settings') : undefined}
              />
              <KpiCard
                icon={Activity}
                label="Platform Activity"
                value={`${data.stats.activeTrips} Live`}
                sub={`${data.stats.verifiedDrivers} verified drivers · ${data.stats.totalPassengers ?? 0} passengers`}
                accent="bg-purple-100 text-purple-700"
              />
            </div>
          )}

          {/* Primary Chart + Role-Focused Secondary Panel */}
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {showRevenueMetric
                      ? '7-Day Fare Revenue (ETB)'
                      : adminRole === 'SUPER_ADMIN'
                        ? '7-Day Platform Activity (Completed Rides)'
                        : '7-Day Completed Fares (Count)'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {showRevenueMetric
                      ? 'Daily gross fare collections (Base Fare + Commission)'
                      : 'Daily paid passenger seats across active fleet'}
                  </p>
                </div>
                <Activity className="h-5 w-5 text-[#FDB82B]" />
              </div>

              <div className="flex h-52 items-end gap-3 pt-4">
                {data.dailyRevenue.map((d) => {
                  const metricValue = showRevenueMetric ? d.amount : d.count;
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
                        {showRevenueMetric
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
                            showRevenueMetric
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

            {/* Right 2 Columns: Tailored to Each Role */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              {adminRole === 'SUPER_ADMIN' ? (
                <>
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        System Health &amp; Integrations
                      </h2>
                      <p className="text-xs text-slate-500">
                        Live runtime status across gateways &amp; security
                      </p>
                    </div>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('settings')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        Settings <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <HealthRow
                      label="Database & API"
                      ok={system?.dbHealthy !== false}
                      value={system?.dbHealthy === false ? 'Issue detected' : 'Connected'}
                    />
                    <HealthRow
                      label="AddisPay Gateway"
                      ok={Boolean(system?.addispayConfigured)}
                      value={`${(system?.addispayMode ?? 'sandbox').toUpperCase()} · ${
                        system?.addispayConfigured ? 'Configured' : 'Fallback'
                      }`}
                    />
                    <HealthRow
                      label="GeezSMS Provider"
                      ok={Boolean(system?.smsConfigured)}
                      value={system?.smsConfigured ? 'Token Active' : 'Not Configured'}
                    />
                    <HealthRow
                      label="Failed Webhooks (24h)"
                      ok={(system?.failedWebhooksLast24h ?? 0) === 0}
                      value={String(system?.failedWebhooksLast24h ?? 0)}
                    />
                    <HealthRow
                      label="Staff MFA Policy"
                      ok={Boolean(system?.requireMfaForStaff)}
                      value={system?.requireMfaForStaff ? 'Required' : 'Optional'}
                    />
                  </div>
                </>
              ) : adminRole === 'OPERATIONS' ? (
                <>
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {(fleet?.pendingVerificationQueue?.length ?? 0) > 0
                          ? 'Driver Verification Queue'
                          : 'Recent Fleet Activity'}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {(fleet?.pendingVerificationQueue?.length ?? 0) > 0
                          ? 'Unverified drivers awaiting review'
                          : 'Latest completed passenger seats'}
                      </p>
                    </div>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('drivers')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        Open Drivers <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {(fleet?.pendingVerificationQueue?.length ?? 0) > 0 ? (
                    <div className="divide-y divide-slate-100 text-xs">
                      {fleet!.pendingVerificationQueue!.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-bold text-slate-800">
                              {d.fullName}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              ID {d.driverCode} · {d.carModel} · {d.plateNumber}
                            </div>
                          </div>
                          {onNavigateTab && (
                            <button
                              type="button"
                              onClick={() => onNavigateTab('drivers')}
                              className="shrink-0 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                            >
                              Verify
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : data.recentTransactions.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No fleet rides recorded yet
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {data.recentTransactions.slice(0, 5).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between py-2.5"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate font-semibold text-slate-800">
                              {tx.driver?.fullName ?? 'Driver'} · Seat {tx.seatNumber ?? '-'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatAddisDate(tx.createdAt, lang)}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Completed
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">
                      Recent Financial Ledger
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
                                ·{' '}
                                {tx.type === 'WITHDRAWAL'
                                  ? 'Withdraw'
                                  : tx.type === 'REFUND'
                                    ? 'Refund'
                                    : `Seat ${tx.seatNumber ?? '-'}`}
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
                            {tx.type === 'WITHDRAWAL' ? '−' : ''}
                            {formatEtb(tx.amount)} Birr
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Role-Tailored Queues & Cross-Department Short Reports */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* FINANCE ONLY: Active Financial Controls & Pending Payouts */}
            {adminRole === 'FINANCE' && finance && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Wallet className="h-4 w-4 text-emerald-600" />
                      <span>Active Financial Controls &amp; Payouts</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Live commission &amp; driver withdrawal policy
                    </p>
                  </div>
                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('settings')}
                      className="text-xs font-bold text-sky-700 hover:underline"
                    >
                      Edit Settings
                    </button>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                  <MiniStat
                    label="Commission"
                    value={
                      finance.commissionConfigured
                        ? `${finance.commissionPercent.toFixed(2)}%`
                        : 'Unset'
                    }
                  />
                  <MiniStat
                    label="Withdrawals"
                    value={finance.withdrawalsEnabled ? 'Enabled' : 'Paused'}
                  />
                  <MiniStat
                    label="Single Max"
                    value={`${formatEtb(finance.maxWithdrawalBirr)}`}
                  />
                  <MiniStat
                    label="Daily Limit"
                    value={`${formatEtb(finance.dailyWithdrawalLimitBirr)}`}
                  />
                </div>

                {finance.pendingWithdrawalItems.length > 0 ? (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Pending Payout Requests</span>
                      {onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab('withdrawals')}
                          className="text-sky-700 hover:underline"
                        >
                          Reconcile All
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                      {finance.pendingWithdrawalItems.map((w) => (
                        <div
                          key={w.id}
                          className="flex items-center justify-between py-2"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800">
                              {w.driverName} ({w.driverCode})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {w.plateNumber} · {formatAddisDate(w.createdAt, lang)}
                            </div>
                          </div>
                          <span className="shrink-0 font-bold text-amber-800">
                            {formatEtb(w.amount)} Birr
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">
                    No pending driver withdrawal requests right now.
                  </p>
                )}
              </div>
            )}

            {/* SYSTEM ADMIN ONLY: Staff Governance & Recent Security Audit Feed */}
            {adminRole === 'SUPER_ADMIN' && governance && (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <FileText className="h-4 w-4 text-amber-600" />
                        <span>Recent Security &amp; Audit Logs</span>
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        System Admin audit stream ({governance.auditEvents24h ?? 0} events in 24h)
                      </p>
                    </div>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('audit-logs')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        Full Audit Logs <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {governance.recentAuditLogs.length === 0 ? (
                    <p className="mt-4 text-center text-xs text-slate-400">
                      No audit logs recorded yet
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100 text-xs">
                      {governance.recentAuditLogs.slice(0, 5).map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-mono font-semibold text-slate-800">
                              {log.action}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {log.actorType} {log.actorId ? `· ${log.actorId}` : ''} ·{' '}
                              {formatAddisDate(log.createdAt, lang)}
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

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <ShieldCheck className="h-4 w-4 text-sky-600" />
                        <span>Staff Governance Summary</span>
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {governance.activeStaffCount} active of {governance.totalStaffCount} staff accounts
                      </p>
                    </div>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('users')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        Manage Staff <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                    {(['SUPER_ADMIN', 'CEO', 'OPERATIONS', 'FINANCE'] as StaffRole[]).map(
                      (r) => {
                        const match = governance.staffByRole?.find((g) => g.role === r);
                        return (
                          <MiniStat
                            key={r}
                            label={ROLE_NAMES[r]}
                            value={String(match?.count ?? 0)}
                          />
                        );
                      },
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-slate-100 pt-3 text-xs">
                    <MiniStat
                      label="Drivers Verified"
                      value={`${data.stats.verifiedDrivers}/${data.stats.totalDrivers}`}
                    />
                    <MiniStat
                      label="Active Campaigns"
                      value={String(campaigns?.activeCount ?? 0)}
                    />
                    <MiniStat
                      label="Open Payouts"
                      value={String(data.stats.pendingWithdrawals ?? 0)}
                    />
                  </div>
                </div>
              </>
            )}

            {/* Operations / Fleet Short Report — shown to CEO & Finance Officer */}
            {(adminRole === 'CEO' || adminRole === 'FINANCE') && fleet && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Car className="h-4 w-4 text-sky-600" />
                      <span>Operations &amp; Fleet Report</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Managed by Operational Officer
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                      {fleet.activeTrips} Live Trips
                    </span>
                    {adminRole === 'CEO' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setDriversHistoryOpen(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                        >
                          <History className="h-3.5 w-3.5 text-sky-700" />
                          <span>
                            {lang === 'am' ? 'የአሽከርካሪዎች ታሪክ' : 'Drivers History'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoutesHistoryOpen(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                        >
                          <History className="h-3.5 w-3.5 text-amber-700" />
                          <span>
                            {lang === 'am' ? 'የመስመሮች ታሪክ' : 'Routes History'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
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

            {/* Finance Short Report — shown to CEO */}
            {adminRole === 'CEO' && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Wallet className="h-4 w-4 text-emerald-600" />
                      <span>Finance &amp; Settlement Report</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Managed by Finance Officer · Withdrawals{' '}
                      {finance?.withdrawalsEnabled ? 'Enabled' : 'Paused'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      {data.stats.commissionConfigured
                        ? `${(finance?.commissionPercent ?? 0).toFixed(2)}% Fee`
                        : 'Unconfigured'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMoneyHistoryOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <History className="h-3.5 w-3.5 text-emerald-700" />
                      <span>
                        {lang === 'am' ? 'የገንዘብ ታሪክ' : 'Money History'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWithdrawalsHistoryOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <History className="h-3.5 w-3.5 text-emerald-700" />
                      <span>
                        {lang === 'am' ? 'የወጪ ታሪክ' : 'Withdrawals History'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefundsHistoryOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <History className="h-3.5 w-3.5 text-rose-700" />
                      <span>
                        {lang === 'am' ? 'የተመላሽ ታሪክ' : 'Refunds History'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                  <MiniStat label="Gross Fares" value={`${formatEtb(data.stats.grossVolume ?? 0)}`} />
                  <MiniStat label="Driver Net" value={`${formatEtb(data.stats.driverNetVolume ?? 0)}`} />
                  <MiniStat label="TarifPay Fee" value={`${formatEtb(data.stats.totalCommission ?? 0)}`} />
                  <MiniStat label="Pending Payouts" value={String(data.stats.pendingWithdrawals ?? 0)} />
                </div>
                <div className="mt-3 text-xs text-slate-500">
                  Wallet liability: <strong className="text-slate-800">{formatEtb(data.stats.totalDriverBalances ?? 0)} Birr</strong> · Settled withdrawals: <strong className="text-slate-800">{formatEtb(data.stats.totalWithdrawn ?? 0)} Birr</strong>
                </div>
              </div>
            )}

            {/* Campaigns & Banners Status Report — shown to Operations, CEO, and Finance */}
            {adminRole !== 'SUPER_ADMIN' && campaigns && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Trophy className="h-4 w-4 text-amber-600" />
                      <span>
                        {adminRole === 'OPERATIONS'
                          ? 'Campaigns & Banners Status'
                          : 'Campaigns & Lottery Report'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {adminRole === 'OPERATIONS'
                        ? `${campaigns.activeBannersCount ?? 0} active landing banners`
                        : 'Prepared by Operational Officer'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                      {campaigns.totalValidEntries} Valid Entries
                    </span>
                    {adminRole === 'CEO' && (
                      <button
                        type="button"
                        onClick={() => setCampaignsHistoryOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                      >
                        <History className="h-3.5 w-3.5 text-amber-600" />
                        <span>
                          {lang === 'am' ? 'የዘመቻ ታሪክ' : 'Campaign History'}
                        </span>
                      </button>
                    )}
                    {adminRole === 'OPERATIONS' && onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('campaigns')}
                        className="text-xs font-bold text-sky-700 hover:underline"
                      >
                        Manage
                      </button>
                    )}
                  </div>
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
                            {c.name}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({c.code})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.entriesCount} entries · Prizes: {c.passengerPrize ?? 'Car'} /{' '}
                            {c.driverPrize ?? 'Car'}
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

            {/* Refund Requests Report / Settlement Queue — Operations, CEO, and Finance */}
            {adminRole !== 'SUPER_ADMIN' && refunds && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <RotateCcw className="h-4 w-4 text-rose-600" />
                      <span>
                        {adminRole === 'FINANCE'
                          ? 'Refund Settlement Queue'
                          : 'Refund Requests Report'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {adminRole === 'OPERATIONS'
                        ? 'Submit refund requests for Finance Officer / CEO review'
                        : adminRole === 'FINANCE'
                          ? 'Review pending requests & record transfer reference after payout'
                          : 'Two-step refunds settled by Finance Officer'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {adminRole === 'FINANCE' && onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('refunds')}
                        className="text-xs font-bold text-sky-700 hover:underline"
                      >
                        Open Refunds
                      </button>
                    )}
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
                              <span className="font-mono">{r.merchOrderId}</span> ·{' '}
                              {formatEtb(r.grossAmount)} Birr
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

            {/* Governance & Audit Highlights — CEO & Finance (System Admin has full card above) */}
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
                  {adminRole === 'CEO' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setStaffHistoryOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                      >
                        <History className="h-3.5 w-3.5 text-purple-700" />
                        <span>
                          {lang === 'am' ? 'የሰራተኞች ታሪክ' : 'Staff History'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSystemHistoryOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                      >
                        <History className="h-3.5 w-3.5 text-sky-700" />
                        <span>
                          {lang === 'am' ? 'የስርዓት ታሪክ' : 'System History'}
                        </span>
                      </button>
                    </div>
                  )}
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

      {/* CEO Read-Only Staff & Role History Modal */}
      {adminRole === 'CEO' && staffHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setStaffHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የሰራተኞች እና የሚና ታሪክ (ለማንበብ ብቻ)'
                    : 'Staff & Role History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStaffHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <StaffHistorySection lang={lang} />
          </div>
        </div>
      )}

      {/* CEO Read-Only Money Settings History Modal */}
      {adminRole === 'CEO' && moneyHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setMoneyHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የገንዘብ ቅንብር ታሪክ (ለማንበብ ብቻ)'
                    : 'Money Settings History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoneyHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <MoneySettingsHistorySection lang={lang} />
          </div>
        </div>
      )}

      {/* CEO Read-Only System Settings History Modal */}
      {adminRole === 'CEO' && systemHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSystemHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የስርዓት ቅንብር ታሪክ (ለማንበብ ብቻ)'
                    : 'System Settings History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSystemHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SystemSettingsHistorySection lang={lang} />
          </div>
        </div>
      )}

      {/* CEO Read-Only Drivers & Verification History Modal */}
      {adminRole === 'CEO' && driversHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setDriversHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የአሽከርካሪዎች ታሪክ (ለማንበብ ብቻ)'
                    : 'Drivers & Verification History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDriversHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <DriverHistorySection lang={lang} />
          </div>
        </div>
      )}

      {/* CEO Read-Only Routes & Fares History Modal */}
      {adminRole === 'CEO' && routesHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setRoutesHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የመስመሮች እና የታሪፍ ታሪክ (ለማንበብ ብቻ)'
                    : 'Routes & Fares History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoutesHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <RouteHistorySection lang={lang} />
          </div>
        </div>
      )}

      {/* CEO Read-Only Campaigns & Lottery History Modal */}
      {adminRole === 'CEO' && campaignsHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setCampaignsHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የዘመቻዎች እና የዕጣ ታሪክ (ለማንበብ ብቻ)'
                    : 'Campaigns & Lottery History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCampaignsHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <CampaignHistorySection lang={lang} />
          </div>
        </div>
      )}

      {/* CEO Read-Only Withdrawals History Modal */}
      {adminRole === 'CEO' && withdrawalsHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setWithdrawalsHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የወጪ ጥያቄዎች ታሪክ (ለማንበብ ብቻ)'
                    : 'Withdrawals Status History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawalsHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <WithdrawalsHistorySection lang={lang} />
          </div>
        </div>
      )}

      {/* CEO Read-Only Refunds History Modal */}
      {adminRole === 'CEO' && refundsHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setRefundsHistoryOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-slate-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'am'
                    ? 'የተመላሽ ጥያቄዎች ታሪክ (ለማንበብ ብቻ)'
                    : 'Refunds Status History (Read-Only)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'am'
                    ? 'የዋና ሥራ አስፈጻሚ የክትትል እይታ'
                    : 'CEO executive oversight view'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundsHistoryOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <RefundsHistorySection lang={lang} />
          </div>
        </div>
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

      {/* CEO Quick Legal Campaign Approval Modal */}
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

function HealthRow({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
      <span className="font-semibold text-slate-700">{label}</span>
      <span
        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
          ok ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
        }`}
      >
        {value}
      </span>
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
  onClick,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  sub: string;
  accent: string;
  onClick?: () => void;
}) {
  const interactive = Boolean(onClick);
  const content = (
    <div className="flex items-start justify-between">
      <div>
        <div className="text-xs font-bold tracking-wider text-slate-500 uppercase">
          {label}
        </div>
        <div className="mt-2 text-2xl font-extrabold text-slate-900">
          {value}
        </div>
        <div className="mt-1 text-xs text-slate-500">{sub}</div>
      </div>
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}
      >
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-[#FDB82B] hover:shadow-sm"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      {content}
    </div>
  );
}
