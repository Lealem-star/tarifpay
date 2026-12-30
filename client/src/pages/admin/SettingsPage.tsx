import {
  AlertTriangle,
  History,
  Info,
  Languages,
  Percent,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../../components/ToastProvider';
import {
  formatAddisDate,
  formatEtb,
  safeStorageGet,
  safeStorageSet,
} from '../../lib/api';
import {
  useGetCommissionConfigQuery,
  useUpdateCommissionConfigMutation,
} from '../../store/api/tarifpayApi';
import type {
  AdminUser,
  CommissionConfig,
  CommissionHistoryItem,
  Lang,
  StaffPermission,
} from '../../types';

interface SettingsPageProps {
  admin: AdminUser;
  permissions?: StaffPermission[];
  lang?: Lang;
  onToggleLang?: () => void;
}

type SettingsTab =
  | 'general'
  | 'commission'
  | 'withdrawals'
  | 'controls'
  | 'history';

const CONFIRM_PREF_KEY = 'tarifpay_settings_require_confirm';

function ToggleSwitch({
  checked,
  onToggle,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'bg-[#07865d]' : 'bg-slate-300'
        }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${checked ? 'translate-x-5.5' : 'translate-x-1'
          }`}
      />
    </button>
  );
}

export function SettingsPage({
  admin,
  permissions,
  lang = 'en',
  onToggleLang,
}: SettingsPageProps) {
  const canManageSettings =
    permissions?.includes('FINANCIAL_SETTINGS_MANAGE') ??
    admin.adminRole === 'FINANCE';

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [commissionConfig, setCommissionConfig] =
    useState<CommissionConfig | null>(null);
  const [history, setHistory] = useState<CommissionHistoryItem[]>([]);

  // Form fields synced with backend CommissionConfig
  const [commissionPercent, setCommissionPercent] = useState('0.00');
  const lastNonZeroRateRef = useRef('1.00');
  const [sampleFare, setSampleFare] = useState('100.00');
  const [withdrawalsEnabled, setWithdrawalsEnabled] = useState(false);
  const [minWithdrawalBirr, setMinWithdrawalBirr] = useState('50.00');
  const [maxWithdrawalBirr, setMaxWithdrawalBirr] = useState('25000.00');
  const [dailyWithdrawalLimitBirr, setDailyWithdrawalLimitBirr] =
    useState('50000.00');
  const [changeReason, setChangeReason] = useState('');

  // UI preferences
  const [requireConfirm, setRequireConfirm] = useState<boolean>(
    () => safeStorageGet(CONFIRM_PREF_KEY) !== 'false',
  );
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const {
    data: commissionData,
    isFetching: loadingConfig,
    error: configQueryError,
    refetch: loadSettings,
  } = useGetCommissionConfigQuery(undefined, { skip: !canManageSettings });

  const [updateCommissionMut, { isLoading: saving }] =
    useUpdateCommissionConfigMutation();

  const applyConfigToForm = useCallback((cfg: CommissionConfig) => {
    const rateStr = cfg.commissionPercent.toFixed(2);
    setCommissionPercent(rateStr);
    if (cfg.commissionPercent > 0) {
      lastNonZeroRateRef.current = rateStr;
    }
    setWithdrawalsEnabled(cfg.withdrawalsEnabled);
    setMinWithdrawalBirr(cfg.minWithdrawalBirr.toFixed(2));
    setMaxWithdrawalBirr(cfg.maxWithdrawalBirr.toFixed(2));
    setDailyWithdrawalLimitBirr(cfg.dailyWithdrawalLimitBirr.toFixed(2));
  }, []);

  useEffect(() => {
    if (commissionData) {
      setCommissionConfig((prev) => {
        if (!prev) applyConfigToForm(commissionData.config);
        return commissionData.config;
      });
      setHistory(commissionData.history ?? []);
    }
  }, [commissionData, applyConfigToForm]);

  useEffect(() => {
    if (configQueryError && 'message' in configQueryError && configQueryError.message) {
      toast.error(configQueryError.message);
    }
  }, [configQueryError]);

  const numericRate = Math.max(0, Math.min(100, Number(commissionPercent) || 0));
  const commissionCollectionEnabled = numericRate > 0;
  const numericSampleFare = Math.max(0, Number(sampleFare) || 0);
  const previewCommissionCents = Math.round(
    (Math.round(numericSampleFare * 100) * Math.round(numericRate * 100)) / 10000,
  );
  const previewDriverCents = Math.round(numericSampleFare * 100);
  const previewPassengerCents = previewDriverCents + previewCommissionCents;

  const isDirty = useMemo(() => {
    if (!commissionConfig) return false;
    return (
      Math.round((Number(commissionPercent) || 0) * 100) !==
      Math.round(commissionConfig.commissionPercent * 100) ||
      withdrawalsEnabled !== commissionConfig.withdrawalsEnabled ||
      Math.round((Number(minWithdrawalBirr) || 0) * 100) !==
      Math.round(commissionConfig.minWithdrawalBirr * 100) ||
      Math.round((Number(maxWithdrawalBirr) || 0) * 100) !==
      Math.round(commissionConfig.maxWithdrawalBirr * 100) ||
      Math.round((Number(dailyWithdrawalLimitBirr) || 0) * 100) !==
      Math.round(commissionConfig.dailyWithdrawalLimitBirr * 100) ||
      changeReason.trim().length > 0
    );
  }, [
    commissionConfig,
    commissionPercent,
    withdrawalsEnabled,
    minWithdrawalBirr,
    maxWithdrawalBirr,
    dailyWithdrawalLimitBirr,
    changeReason,
  ]);

  function handleRateChange(val: string) {
    setCommissionPercent(val);
    const n = Number(val);
    if (Number.isFinite(n) && n > 0 && n <= 100) {
      lastNonZeroRateRef.current = val;
    }
  }

  function handleToggleCommissionCollection() {
    if (commissionCollectionEnabled) {
      if (numericRate > 0) {
        lastNonZeroRateRef.current = numericRate.toFixed(2);
      }
      setCommissionPercent('0.00');
    } else {
      setCommissionPercent(lastNonZeroRateRef.current || '1.00');
    }
  }

  function handleToggleRequireConfirm() {
    const next = !requireConfirm;
    setRequireConfirm(next);
    safeStorageSet(CONFIRM_PREF_KEY, next ? 'true' : 'false');
  }

  function handleReset() {
    if (!commissionConfig) return;
    applyConfigToForm(commissionConfig);
    setChangeReason('');
    toast.info('Changes reset to last saved server configuration.');
  }

  function validateForm(): string | null {
    const rate = Number(commissionPercent);
    const min = Number(minWithdrawalBirr);
    const max = Number(maxWithdrawalBirr);
    const daily = Number(dailyWithdrawalLimitBirr);

    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      return 'Commission rate must be between 0.00% and 100.00%.';
    }
    if (!Number.isFinite(min) || min <= 0) {
      return 'Minimum withdrawal must be greater than 0.00 ETB.';
    }
    if (!Number.isFinite(max) || max <= 0 || min > max) {
      return 'Minimum withdrawal cannot exceed maximum single withdrawal.';
    }
    if (!Number.isFinite(daily) || daily < max) {
      return 'Daily withdrawal limit must be at least the maximum single withdrawal.';
    }
    return null;
  }

  function requestSave() {
    const validationError = validateForm();
    if (validationError) {
      toast.warning(validationError);
      return;
    }
    if (requireConfirm) {
      setConfirmModalOpen(true);
    } else {
      void executeSave();
    }
  }

  async function executeSave() {
    setConfirmModalOpen(false);
    try {
      const res = await updateCommissionMut({
        commissionPercent,
        addispaySharePercent: '0.00',
        tarifpaySharePercent: '100.00',
        withdrawalsEnabled,
        minWithdrawalBirr,
        maxWithdrawalBirr,
        dailyWithdrawalLimitBirr,
        ...(changeReason.trim() ? { reason: changeReason.trim() } : {}),
      }).unwrap();
      setCommissionConfig(res.config);
      if (res.history) setHistory(res.history);
      applyConfigToForm(res.config);
      setChangeReason('');
      toast.success('Financial configuration saved to database.');
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to save configuration.',
      );
    }
  }

  const tabs: Array<{ id: SettingsTab; label: string; visible: boolean }> = [
    { id: 'general', label: 'General', visible: true },
    { id: 'commission', label: 'Commission', visible: canManageSettings },
    {
      id: 'withdrawals',
      label: 'Withdrawals & Payouts',
      visible: canManageSettings,
    },
    { id: 'controls', label: 'Payment Controls', visible: canManageSettings },
    {
      id: 'history',
      label: 'Configuration History',
      visible: canManageSettings,
    },
  ];

  return (
    <div className="space-y-5 pb-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {canManageSettings
              ? 'Manage workspace preferences, commission policies, and payment controls.'
              : 'Manage workspace preferences and portal display settings.'}
          </p>
        </div>

        {canManageSettings && (
          <div className="flex items-center gap-2">
            {loadingConfig ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-600">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Loading...
              </span>
            ) : commissionConfig?.isConfigured ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e9fbf3] px-3.5 py-1.5 text-xs font-bold text-[#07865d]">
                <span className="h-2 w-2 rounded-full bg-[#07865d]" />
                Configuration Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1.5 text-xs font-bold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5" />
                Setup Required (Live Payments Blocked)
              </span>
            )}
          </div>
        )}
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex gap-1.5 overflow-x-auto rounded-xl bg-[#eef1f6] p-1.5"
      >
        {tabs
          .filter((t) => t.visible)
          .map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-xs sm:text-sm font-bold transition ${active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
      </div>

      {/* TAB 1: GENERAL */}
      {activeTab === 'general' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <SettingsIcon className="h-4.5 w-4.5 text-[#d99100]" />
                  <span>Workspace Preferences</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Set your preferred language and portal display options.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Portal Display Language
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    Current language:{' '}
                    {lang === 'am' ? 'አማርኛ (Amharic)' : 'English (EN)'}
                  </div>
                </div>
                {onToggleLang && (
                  <button
                    type="button"
                    onClick={onToggleLang}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Languages className="h-3.5 w-3.5 text-[#d99100]" />
                    <span>
                      {lang === 'am' ? 'Switch to English' : 'Switch to አማርኛ'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {canManageSettings && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                      <Info className="h-4.5 w-4.5 text-[#d99100]" />
                      <span>Financial Configuration Overview</span>
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Your key financial policies at a glance.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${commissionConfig?.isConfigured
                      ? 'bg-[#e9fbf3] text-[#07865d]'
                      : 'bg-amber-100 text-amber-800'
                      }`}
                  >
                    {commissionConfig?.isConfigured ? 'Configured' : 'Pending'}
                  </span>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-[11px] font-bold text-slate-500">
                      Platform Commission
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#b97900]">
                      {numericRate.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Added to driver fare
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-[11px] font-bold text-slate-500">
                      Minimum Withdrawal
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                      {formatEtb(Number(minWithdrawalBirr) || 0)} ETB
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Per withdrawal
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-[11px] font-bold text-slate-500">
                      Withdrawals
                    </div>
                    <div
                      className={`mt-1.5 text-2xl font-extrabold ${withdrawalsEnabled ? 'text-[#07865d]' : 'text-amber-700'
                        }`}
                    >
                      {withdrawalsEnabled ? 'Enabled' : 'Paused'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Global availability
                    </div>
                  </div>
                </div>

                <div className="flex gap-2.5 rounded-xl border border-[#d9eaff] bg-[#f0f7ff] px-3.5 py-3 text-xs text-[#355477]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#23476d]" />
                  <div>
                    <strong className="text-[#23476d]">Good practice:</strong>{' '}
                    Keep financial policy changes restricted to authorized Finance
                    Officers and include a clear reason in the audit trail.
                  </div>
                </div>
              </div>
            )}
          </div>

          {canManageSettings && (
            <div className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-extrabold text-slate-900">
                Configuration Status
              </h2>
              <p className="mt-1 mb-4 text-xs text-slate-500">
                Current workspace health
              </p>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">Commission rules</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${commissionConfig?.isConfigured
                      ? 'bg-[#e9fbf3] text-[#07865d]'
                      : 'bg-amber-100 text-amber-800'
                      }`}
                  >
                    {commissionConfig?.isConfigured ? 'Active' : 'Unconfigured'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">Withdrawal policy</span>
                  <span className="rounded-full bg-[#e9fbf3] px-2.5 py-0.5 text-[11px] font-bold text-[#07865d]">
                    Active
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">Payment controls</span>
                  <span className="rounded-full bg-[#e9fbf3] px-2.5 py-0.5 text-[11px] font-bold text-[#07865d]">
                    Normal
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 mt-2">
                  <span className="text-slate-600">Last saved</span>
                  <strong className="text-right text-slate-900">
                    {commissionConfig?.updatedAt
                      ? formatAddisDate(commissionConfig.updatedAt, lang)
                      : 'Not yet saved'}
                  </strong>
                </div>
                {commissionConfig?.updatedBy && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-600">Updated by</span>
                    <span className="font-semibold text-slate-800">
                      {commissionConfig.updatedBy.fullName}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMMISSION */}
      {activeTab === 'commission' && canManageSettings && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                    <Percent className="h-4.5 w-4.5 text-[#d99100]" />
                    <span>Commission Agreement</span>
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Configure the TarifPay fee percentage added on top of the
                    driver&apos;s fare.
                  </p>
                </div>
                <span className="rounded-full bg-[#e9fbf3] px-2.5 py-1 text-[11px] font-bold text-[#07865d]">
                  {commissionConfig?.isConfigured ? 'Active Policy' : 'Draft'}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="commission-rate"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    TarifPay Commission Rate *
                  </label>
                  <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#e7a500] focus-within:ring-2 focus-within:ring-[#ffbd2e]/25">
                    <input
                      id="commission-rate"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      required
                      value={commissionPercent}
                      onChange={(e) => handleRateChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                    />
                    <span className="border-l border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-500">
                      %
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Enter a percentage from 0 to 100. Changes update the live
                    fare preview immediately.
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 block text-xs font-bold text-slate-700">
                    Commission Calculation Method
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800">
                    Added on top of driver fare (passenger pays fee · 100%
                    TarifPay)
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Driver receives full route fare; TarifPay adds only its own
                    commission percentage to the checkout total.
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 block text-xs font-bold text-slate-700">
                    Rounding Method
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800">
                    HALF_UP — 2 decimal places (0.01 ETB)
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="sample-fare"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Sample Driver Fare (Preview)
                  </label>
                  <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#e7a500] focus-within:ring-2 focus-within:ring-[#ffbd2e]/25">
                    <input
                      id="sample-fare"
                      type="number"
                      min="0"
                      step="0.01"
                      value={sampleFare}
                      onChange={(e) => setSampleFare(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                    />
                    <span className="border-l border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-500">
                      ETB
                    </span>
                  </div>
                </div>

                <div className="flex gap-2.5 rounded-xl border border-[#d9eaff] bg-[#f0f7ff] px-3.5 py-3 text-xs text-[#355477]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#23476d]" />
                  <div>
                    Rates are snapshotted onto each fare transaction upon
                    settlement. Saving here updates live AddisPay checkout
                    immediately.
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Policy Activation &amp; Audit Note
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enable or pause commission collection and record why an update
                  was made.
                </p>
              </div>

              <div>
                <label
                  htmlFor="change-reason"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Change Reason (Optional, logged in Audit Trail)
                </label>
                <input
                  id="change-reason"
                  type="text"
                  maxLength={200}
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="e.g. Set initial 1% TarifPay passenger fee for Bahir Dar pilot"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#e7a500] focus:ring-2 focus:ring-[#ffbd2e]/25"
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Commission Collection Enabled
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Allow TarifPay to add the configured commission on trips
                    (turning off sets rate to 0.00%).
                  </div>
                </div>
                <ToggleSwitch
                  checked={commissionCollectionEnabled}
                  onToggle={handleToggleCommissionCollection}
                  ariaLabel="Toggle commission collection"
                />
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4">
                <h2 className="text-base font-extrabold text-slate-900">
                  Live Fare Preview
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Illustrative transaction breakdown
                </p>
              </div>

              <div className="rounded-xl border border-[#f5df9e] bg-[#fff9e8] p-4">
                <div className="mb-2.5 text-[11px] font-extrabold tracking-wider text-[#805000] uppercase">
                  Fare breakdown · ETB
                </div>
                <div className="flex justify-between py-1.5 text-xs text-slate-700">
                  <span>Driver fare</span>
                  <strong className="tabular-nums text-slate-900">
                    {formatEtb(previewDriverCents / 100)}
                  </strong>
                </div>
                <div className="flex justify-between py-1.5 text-xs text-slate-700">
                  <span>TarifPay commission</span>
                  <strong className="tabular-nums text-[#b97900]">
                    {formatEtb(previewCommissionCents / 100)}
                  </strong>
                </div>
                <div className="mt-1.5 flex justify-between border-t border-[#f1d98e] pt-3 text-sm font-extrabold text-slate-900">
                  <span>Passenger pays</span>
                  <strong className="tabular-nums">
                    {formatEtb(previewPassengerCents / 100)} ETB
                  </strong>
                </div>
                <div className="flex justify-between pt-2 text-xs text-slate-700">
                  <span>Driver receives</span>
                  <strong className="tabular-nums text-[#07865d]">
                    {formatEtb(previewDriverCents / 100)} ETB
                  </strong>
                </div>
              </div>

              <p className="mt-3 text-[11px] text-slate-500">
                Calculated using the same HALF_UP 2-decimal rounding applied by
                the backend checkout endpoint.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-3">
                <h2 className="text-base font-extrabold text-slate-900">
                  Commission Summary
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  At the current sample fare
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-[11px] font-bold text-slate-500">
                  TarifPay earns per fare
                </div>
                <div className="mt-1.5 text-2xl font-extrabold text-[#b97900]">
                  {formatEtb(previewCommissionCents / 100)} ETB
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {numericRate.toFixed(2)}% of driver fare
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: WITHDRAWALS & PAYOUTS */}
      {activeTab === 'withdrawals' && canManageSettings && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <Wallet className="h-4.5 w-4.5 text-[#d99100]" />
                  <span>Withdrawal Limits</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Set transaction-level and daily withdrawal boundaries.
                </p>
              </div>

              <div>
                <label
                  htmlFor="min-withdrawal"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Minimum Withdrawal *
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#e7a500] focus-within:ring-2 focus-within:ring-[#ffbd2e]/25">
                  <input
                    id="min-withdrawal"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={minWithdrawalBirr}
                    onChange={(e) => setMinWithdrawalBirr(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                  />
                  <span className="border-l border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-500">
                    ETB
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="max-withdrawal"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Maximum Single Withdrawal *
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#e7a500] focus-within:ring-2 focus-within:ring-[#ffbd2e]/25">
                  <input
                    id="max-withdrawal"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={maxWithdrawalBirr}
                    onChange={(e) => setMaxWithdrawalBirr(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                  />
                  <span className="border-l border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-500">
                    ETB
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="daily-withdrawal"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Daily Withdrawal Limit *
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#e7a500] focus-within:ring-2 focus-within:ring-[#ffbd2e]/25">
                  <input
                    id="daily-withdrawal"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={dailyWithdrawalLimitBirr}
                    onChange={(e) =>
                      setDailyWithdrawalLimitBirr(e.target.value)
                    }
                    className="w-full px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                  />
                  <span className="border-l border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-500">
                    ETB
                  </span>
                </div>
              </div>

              <div className="flex gap-2.5 rounded-xl border border-[#d9eaff] bg-[#f0f7ff] px-3.5 py-3 text-xs text-[#355477]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#23476d]" />
                <div>
                  Validation rule: minimum withdrawal must not exceed maximum
                  single withdrawal, and the daily limit must be at least the
                  single-withdrawal maximum.
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-extrabold text-slate-900">
                Withdrawal Availability
              </h2>
              <p className="mt-1 mb-4 text-xs text-slate-500">
                Pause or resume new driver withdrawal requests.
              </p>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Global Driver Withdrawals
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Emergency stop switch for all new driver withdrawal
                    requests.
                  </div>
                </div>
                <ToggleSwitch
                  checked={withdrawalsEnabled}
                  onToggle={() => setWithdrawalsEnabled((v) => !v)}
                  ariaLabel="Toggle driver withdrawals"
                />
              </div>
            </div>
          </div>

          <div className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Current Limits Summary
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Configured ETB boundaries
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-[11px] font-bold text-slate-500">Minimum</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatEtb(Number(minWithdrawalBirr) || 0)} ETB
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-[11px] font-bold text-slate-500">
                Max per transaction
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatEtb(Number(maxWithdrawalBirr) || 0)} ETB
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-[11px] font-bold text-slate-500">
                Daily cap
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatEtb(Number(dailyWithdrawalLimitBirr) || 0)} ETB
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENT CONTROLS */}
      {activeTab === 'controls' && canManageSettings && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
              <div className="mb-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#d99100]" />
                  <span>Payment &amp; Financial Controls</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Operational safeguards for sensitive money movement.
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Driver Withdrawals Enabled
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Permit active drivers to submit new withdrawal requests.
                  </div>
                </div>
                <ToggleSwitch
                  checked={withdrawalsEnabled}
                  onToggle={() => setWithdrawalsEnabled((v) => !v)}
                  ariaLabel="Toggle driver withdrawals"
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Commission Collection Enabled
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Collect the active TarifPay commission percentage on
                    passenger fares.
                  </div>
                </div>
                <ToggleSwitch
                  checked={commissionCollectionEnabled}
                  onToggle={handleToggleCommissionCollection}
                  ariaLabel="Toggle commission collection"
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Require Confirmation Before Saving
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Prompt for explicit confirmation whenever updating live
                    financial rules.
                  </div>
                </div>
                <ToggleSwitch
                  checked={requireConfirm}
                  onToggle={handleToggleRequireConfirm}
                  ariaLabel="Toggle save confirmation"
                />
              </div>
            </div>

            <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <strong>Emergency controls:</strong> Disabling withdrawals
                pauses new driver payout requests without altering existing
                wallet balances or already-settled transactions.
              </div>
            </div>
          </div>

          <div className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-extrabold text-slate-900">
              Control Status
            </h2>
            <p className="mt-1 mb-4 text-xs text-slate-500">
              Current switch states
            </p>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-600">Withdrawal requests</span>
                <strong
                  className={
                    withdrawalsEnabled ? 'text-[#07865d]' : 'text-amber-700'
                  }
                >
                  {withdrawalsEnabled ? 'Enabled' : 'Paused'}
                </strong>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-600">Commission collection</span>
                <strong
                  className={
                    commissionCollectionEnabled
                      ? 'text-[#07865d]'
                      : 'text-slate-500'
                  }
                >
                  {commissionCollectionEnabled
                    ? `Enabled (${numericRate.toFixed(2)}%)`
                    : 'Disabled (0.00%)'}
                </strong>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-600">Save confirmation</span>
                <strong className="text-slate-900">
                  {requireConfirm ? 'Required' : 'Optional'}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CONFIGURATION HISTORY */}
      {activeTab === 'history' && canManageSettings && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                <History className="h-4.5 w-4.5 text-[#d99100]" />
                <span>Configuration History</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Persisted database audit trail of financial settings updates.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#e9fbf3] px-2.5 py-1 text-[11px] font-bold text-[#07865d]">
                Audit trail
              </span>
              <button
                type="button"
                onClick={() => void loadSettings()}
                disabled={loadingConfig}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loadingConfig ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-3">Updated at</th>
                  <th className="px-3 py-3">Configuration</th>
                  <th className="px-3 py-3">Change Details</th>
                  <th className="px-3 py-3">Changed by</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No commission or withdrawal policy updates recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3 whitespace-nowrap text-slate-700">
                        {formatAddisDate(item.createdAt, lang)}
                      </td>
                      <td className="px-3 py-3 font-semibold text-slate-900">
                        Commission &amp; Withdrawals
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                        {item.details ?? '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700">
                        {item.actorId ?? 'Finance Officer'}
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-[#e9fbf3] px-2.5 py-0.5 text-[11px] font-bold text-[#07865d]">
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sticky Bottom Action Bar */}
      {canManageSettings && activeTab !== 'history' && (
        <div className="sticky bottom-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3.5 sm:px-6 lg:px-8 backdrop-blur-md">
          <div className="text-xs text-slate-500">
            {isDirty ? (
              <span className="font-bold text-amber-700">
                ● Unsaved changes
              </span>
            ) : commissionConfig?.updatedAt ? (
              <span>
                All changes saved · Updated{' '}
                {formatAddisDate(commissionConfig.updatedAt, lang)}
              </span>
            ) : (
              <span>Configuration not yet saved to database</span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving || !commissionConfig}
              onClick={handleReset}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={requestSave}
              className="inline-flex items-center gap-2 rounded-xl bg-[#ffbd2e] px-4 py-2 text-xs font-extrabold text-[#352500] shadow-xs hover:bg-[#f3ae1d] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setConfirmModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Confirm Financial Configuration Update
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Apply <strong>{numericRate.toFixed(2)}%</strong> TarifPay
              commission (added on top of driver fare), withdrawal limits (
              {formatEtb(Number(minWithdrawalBirr) || 0)} –{' '}
              {formatEtb(Number(maxWithdrawalBirr) || 0)} ETB /{' '}
              {formatEtb(Number(dailyWithdrawalLimitBirr) || 0)} ETB daily), and
              set global driver withdrawals to{' '}
              <strong>{withdrawalsEnabled ? 'Enabled' : 'Paused'}</strong>?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void executeSave()}
                className="rounded-xl bg-[#ffbd2e] px-4 py-2 text-xs font-extrabold text-[#352500] hover:bg-[#f3ae1d]"
              >
                Confirm &amp; Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
