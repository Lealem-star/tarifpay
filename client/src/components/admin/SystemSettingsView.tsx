import {
  RefreshCw,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { formatAddisDate } from '../../lib/api';
import {
  useGetSystemSettingsQuery,
  useTestAddisPayConnectionMutation,
  useTestGeezSmsBalanceMutation,
  useUpdateSystemSettingsMutation,
} from '../../store/api/tarifpayApi';
import { toast as appToast } from '../ToastProvider';
import { SystemSettingsHistorySection } from './SystemSettingsHistorySection';
import type {
  Lang,
  SystemSettingsConfig,
  SystemSettingsStatus,
} from '../../types';

type SystemTab =
  | 'General'
  | 'Security'
  | 'Integrations'
  | 'Notifications'
  | 'System Health'
  | 'Backups'
  | 'History';

const TABS: SystemTab[] = [
  'General',
  'Security',
  'Integrations',
  'Notifications',
  'System Health',
  'Backups',
  'History',
];

const TAB_NOTES: Record<SystemTab, string> = {
  General:
    'የሲስተሙ መሰረታዊ መረጃ። Maintenance mode ሲበራ ተጠቃሚዎች ለጊዜው መጠቀም አይችሉም።',
  Security:
    'ያልተፈቀደለት ሰው እንዳይገባ መከላከያ። MFA ማለት ከpassword በተጨማሪ ሁለተኛ ማረጋገጫ ነው።',
  Integrations:
    'AddisPay ጋር ያለው ግንኙነት። Webhook ማለት ክፍያ ሲፈጸም AddisPay ለሰርቨራችን የሚልከው መልዕክት ነው። ሚስጥራዊ ቁልፎች በስክሪን አይታዩም።',
  Notifications: 'SMS እና የአሽከርካሪ መልዕክቶች የሚላኩበት አገልግሎት።',
  'System Health': 'ሰርቨር፣ API እና database መስራታቸውን መከታተያ።',
  Backups:
    'መረጃ ቢጠፋ ለመመለስ። Backup መኖሩ ብቻ አይበቃም፣ መመለስ እንደሚቻል መሞከር አለበት።',
  History:
    'የጥገና ሁኔታ፣ የደህንነት ፖሊሲ እና መሰረታዊ የስርዓት ቅንብሮች ታሪክ (ማን፣ ምን፣ መቼ እና ከምን ወደ ምን እንደቀየረ)።',
};

interface SystemSettingsViewProps {
  lang?: Lang;
}

export function SystemSettingsView({ lang = 'en' }: SystemSettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SystemTab>('General');
  const [savedConfig, setSavedConfig] = useState<SystemSettingsConfig | null>(
    null,
  );
  const [draft, setDraft] = useState<SystemSettingsConfig>({
    appName: 'TarifPay',
    supportEmail: 'support@tarifpay.et',
    defaultLanguage: 'AM',
    maintenanceMode: false,
    requireMfaForStaff: false,
    minPasswordLength: 8,
    maxFailedLoginAttempts: 5,
    sessionTimeoutMinutes: 480,
    updatedAt: null,
  });
  const [status, setStatus] = useState<SystemSettingsStatus | null>(null);

  const [addispayTestResult, setAddispayTestResult] = useState<string | null>(
    null,
  );
  const [smsBalanceResult, setSmsBalanceResult] = useState<string | null>(null);

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');

  const {
    data: settingsData,
    isFetching: loading,
    error: settingsQueryError,
    refetch,
  } = useGetSystemSettingsQuery();
  const [updateSettingsMut, { isLoading: saving }] =
    useUpdateSystemSettingsMutation();
  const [testAddisPayMut, { isLoading: testingAddisPay }] =
    useTestAddisPayConnectionMutation();
  const [testSmsMut, { isLoading: testingSms }] =
    useTestGeezSmsBalanceMutation();

  const showToast = useCallback((text: string, ok = true) => {
    if (ok) {
      appToast.success(text);
    } else {
      appToast.error(text);
    }
  }, []);

  useEffect(() => {
    if (settingsData) {
      setSavedConfig((prev) => {
        if (!prev) setDraft(settingsData.settings);
        return settingsData.settings;
      });
      setStatus(settingsData.status);
    }
  }, [settingsData]);

  useEffect(() => {
    if (settingsQueryError && 'message' in settingsQueryError && settingsQueryError.message) {
      showToast(settingsQueryError.message, false);
    }
  }, [settingsQueryError, showToast]);

  const isGeneralDirty = useMemo(() => {
    if (!savedConfig) return false;
    return (
      draft.appName.trim() !== savedConfig.appName ||
      draft.supportEmail.trim() !== savedConfig.supportEmail ||
      draft.defaultLanguage !== savedConfig.defaultLanguage ||
      draft.maintenanceMode !== savedConfig.maintenanceMode
    );
  }, [draft, savedConfig]);

  const isSecurityDirty = useMemo(() => {
    if (!savedConfig) return false;
    return (
      draft.requireMfaForStaff !== savedConfig.requireMfaForStaff ||
      Number(draft.minPasswordLength) !== savedConfig.minPasswordLength ||
      Number(draft.maxFailedLoginAttempts) !==
        savedConfig.maxFailedLoginAttempts ||
      Number(draft.sessionTimeoutMinutes) !== savedConfig.sessionTimeoutMinutes
    );
  }, [draft, savedConfig]);

  const isEditableTab = activeTab === 'General' || activeTab === 'Security';
  const currentTabDirty =
    activeTab === 'General'
      ? isGeneralDirty
      : activeTab === 'Security'
        ? isSecurityDirty
        : false;
  const anyDirty = isGeneralDirty || isSecurityDirty;

  const hasRiskChange = useMemo(() => {
    if (!savedConfig) return false;
    return (
      draft.maintenanceMode !== savedConfig.maintenanceMode ||
      draft.requireMfaForStaff !== savedConfig.requireMfaForStaff
    );
  }, [draft, savedConfig]);

  function validateDraft(): string | null {
    if (draft.appName.trim().length < 2) {
      return 'App name must be at least 2 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.supportEmail.trim())) {
      return 'Please enter a valid support email address.';
    }
    const minPw = Number(draft.minPasswordLength);
    if (!Number.isInteger(minPw) || minPw < 6 || minPw > 32) {
      return 'Minimum password length must be between 6 and 32.';
    }
    const maxFail = Number(draft.maxFailedLoginAttempts);
    if (!Number.isInteger(maxFail) || maxFail < 3 || maxFail > 20) {
      return 'Lock after failed logins must be between 3 and 20.';
    }
    const sessionMin = Number(draft.sessionTimeoutMinutes);
    if (!Number.isInteger(sessionMin) || sessionMin < 5 || sessionMin > 10080) {
      return 'Session timeout must be between 5 and 10080 minutes.';
    }
    return null;
  }

  function handleRequestSave() {
    const err = validateDraft();
    if (err) {
      showToast(err, false);
      return;
    }
    if (hasRiskChange) {
      setConfirmPassword('');
      setPwModalOpen(true);
    } else {
      void executeSave();
    }
  }

  async function executeSave(passwordForRisk?: string) {
    try {
      const res = await updateSettingsMut({
        appName: draft.appName.trim(),
        supportEmail: draft.supportEmail.trim(),
        defaultLanguage: draft.defaultLanguage,
        maintenanceMode: draft.maintenanceMode,
        requireMfaForStaff: draft.requireMfaForStaff,
        minPasswordLength: Number(draft.minPasswordLength),
        maxFailedLoginAttempts: Number(draft.maxFailedLoginAttempts),
        sessionTimeoutMinutes: Number(draft.sessionTimeoutMinutes),
        ...(passwordForRisk ? { confirmPassword: passwordForRisk } : {}),
      }).unwrap();
      setSavedConfig(res.settings);
      setDraft(res.settings);
      setStatus(res.status);
      setPwModalOpen(false);
      setConfirmPassword('');
      showToast('System settings saved.');
    } catch (err) {
      showToast(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to save system settings.',
        false,
      );
    }
  }

  function handleConfirmPasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (!confirmPassword.trim()) {
      showToast('Password is required. Nothing changed.', false);
      return;
    }
    void executeSave(confirmPassword);
  }

  function handleReset() {
    if (!savedConfig) return;
    setDraft(savedConfig);
    showToast('Changes reset to saved settings.');
  }

  async function handleTestAddisPay() {
    setAddispayTestResult(null);
    try {
      const res = await testAddisPayMut().unwrap();
      setAddispayTestResult(res.message);
      showToast(res.message, res.reachable);
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'AddisPay connectivity test failed.';
      setAddispayTestResult(msg);
      showToast(msg, false);
    }
  }

  async function handleTestSmsBalance() {
    setSmsBalanceResult(null);
    try {
      const res = await testSmsMut().unwrap();
      const formatted = JSON.stringify(res);
      setSmsBalanceResult(formatted);
      showToast('GeezSMS balance check completed.');
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to check GeezSMS balance.';
      setSmsBalanceResult(msg);
      showToast(msg, false);
    }
  }

  return (
    <div className="max-w-[1100px] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B2239]">Settings</h1>
          <p className="mt-0.5 text-sm text-[#5F6B7D]">
            Manage users, security and system configuration.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#EEF1F6] px-3 py-1 text-xs font-semibold text-[#0B2239]">
            Settings / {activeTab}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E9F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0B2239] hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Horizontal Tab Strip */}
      <nav
        aria-label="System settings sections"
        className="flex gap-1 overflow-x-auto rounded-[14px] bg-[#EEF1F6] p-1.5"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab)}
              className={`flex-none whitespace-nowrap rounded-[10px] px-3.5 py-2.5 text-sm transition ${
                active
                  ? 'bg-white font-bold text-[#0B2239] shadow-[0_1px_4px_rgba(11,34,57,0.13)]'
                  : 'font-medium text-[#0B2239] hover:bg-white/50'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </nav>

      {/* Amharic Contextual Guidance Banner */}
      <p
        lang="am"
        className="rounded-[10px] bg-[#FFF6DD] px-4 py-3 text-sm text-[#0B2239]"
      >
        {TAB_NOTES[activeTab]}
      </p>

      {/* Main Card Body */}
      {activeTab === 'History' ? (
        <SystemSettingsHistorySection lang={lang} />
      ) : (
      <div className="overflow-x-auto rounded-[14px] border border-[#E5E9F0] bg-white px-5.5 py-1.5">
        {activeTab === 'General' && (
          <div className="divide-y divide-[#E5E9F0]">
            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">App name</div>
                <small className="block text-xs text-[#5F6B7D]">
                  Shown to all users
                </small>
              </div>
              <input
                type="text"
                value={draft.appName}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, appName: e.target.value }))
                }
                className="w-[220px] max-w-full rounded-lg border border-[#CBD3DF] px-2.5 py-2 text-sm text-[#0B2239] outline-none focus:border-[#0B2239]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">Support email</div>
                <small className="block text-xs text-[#5F6B7D]">
                  Where users ask for help
                </small>
              </div>
              <input
                type="email"
                value={draft.supportEmail}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, supportEmail: e.target.value }))
                }
                className="w-[220px] max-w-full rounded-lg border border-[#CBD3DF] px-2.5 py-2 text-sm text-[#0B2239] outline-none focus:border-[#0B2239]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Default language
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  For new users
                </small>
              </div>
              <select
                value={draft.defaultLanguage}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    defaultLanguage: e.target.value as 'EN' | 'AM',
                  }))
                }
                className="w-[220px] max-w-full rounded-lg border border-[#CBD3DF] bg-white px-2.5 py-2 text-sm text-[#0B2239] outline-none focus:border-[#0B2239]"
              >
                <option value="AM">አማርኛ</option>
                <option value="EN">English</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Maintenance mode
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Pauses the app for users (requires password confirmation)
                </small>
              </div>
              <input
                type="checkbox"
                checked={draft.maintenanceMode}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    maintenanceMode: e.target.checked,
                  }))
                }
                aria-label="Maintenance mode"
                className="h-5 w-5 shrink-0 accent-[#0B2239] cursor-pointer"
              />
            </div>
          </div>
        )}

        {activeTab === 'Security' && (
          <div className="divide-y divide-[#E5E9F0]">
            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Require MFA for staff
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Second step policy flag (requires password confirmation)
                </small>
              </div>
              <input
                type="checkbox"
                checked={draft.requireMfaForStaff}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    requireMfaForStaff: e.target.checked,
                  }))
                }
                aria-label="Require MFA for staff"
                className="h-5 w-5 shrink-0 accent-[#0B2239] cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Minimum password length
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Longer is stronger (6–32 characters)
                </small>
              </div>
              <input
                type="number"
                min={6}
                max={32}
                value={draft.minPasswordLength}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    minPasswordLength: Number(e.target.value),
                  }))
                }
                className="w-[220px] max-w-full rounded-lg border border-[#CBD3DF] px-2.5 py-2 text-sm text-[#0B2239] outline-none focus:border-[#0B2239]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Lock after failed logins
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Number of attempts (3–20)
                </small>
              </div>
              <input
                type="number"
                min={3}
                max={20}
                value={draft.maxFailedLoginAttempts}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    maxFailedLoginAttempts: Number(e.target.value),
                  }))
                }
                className="w-[220px] max-w-full rounded-lg border border-[#CBD3DF] px-2.5 py-2 text-sm text-[#0B2239] outline-none focus:border-[#0B2239]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Session timeout (minutes)
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Signs out idle users
                </small>
              </div>
              <input
                type="number"
                min={5}
                max={10080}
                value={draft.sessionTimeoutMinutes}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    sessionTimeoutMinutes: Number(e.target.value),
                  }))
                }
                className="w-[220px] max-w-full rounded-lg border border-[#CBD3DF] px-2.5 py-2 text-sm text-[#0B2239] outline-none focus:border-[#0B2239]"
              />
            </div>
          </div>
        )}

        {activeTab === 'Integrations' && (
          <div className="divide-y divide-[#E5E9F0]">
            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  AddisPay API key
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Stored on the server only ({status?.integrations.addispayBaseUrl ?? '—'} ·{' '}
                  mode: {status?.integrations.addispayMode ?? '—'})
                </small>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${
                  status?.integrations.addispayConfigured
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-[#EEF1F6] text-[#0B2239]'
                }`}
              >
                {status?.integrations.addispayConfigured
                  ? 'Configured (live)'
                  : 'Sandbox / Not configured'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Webhook secret
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Notify URL: {status?.integrations.addispayNotifyUrl ?? '—'}
                </small>
              </div>
              <span className="rounded-full bg-[#EEF1F6] px-3 py-1 text-xs font-bold text-[#0B2239] whitespace-nowrap">
                {status?.integrations.webhookSecretConfigured
                  ? 'Configured'
                  : 'Not configured'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  AddisPay connection
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  {addispayTestResult ?? 'Check that the gateway responds'}
                </small>
              </div>
              <button
                type="button"
                disabled={testingAddisPay}
                onClick={() => void handleTestAddisPay()}
                className="rounded-[10px] bg-[#EEF1F6] px-4 py-2.5 text-xs font-bold text-[#0B2239] hover:bg-slate-200 disabled:opacity-50"
              >
                {testingAddisPay ? 'Testing...' : 'Test connection'}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'Notifications' && (
          <div className="divide-y divide-[#E5E9F0]">
            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">SMS service</div>
                <small className="block text-xs text-[#5F6B7D]">
                  {smsBalanceResult
                    ? `Balance check: ${smsBalanceResult}`
                    : `Receipts and OTP codes (${status?.notifications.smsProvider ?? 'GeezSMS v1'}${
                        status?.notifications.smsSenderId
                          ? ` · Sender ${status.notifications.smsSenderId}`
                          : ''
                      })`}
                </small>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${
                    status?.notifications.smsConfigured
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#EEF1F6] text-[#0B2239]'
                  }`}
                >
                  {status?.notifications.smsConfigured
                    ? 'Configured'
                    : 'Token missing'}
                </span>
                {status?.notifications.smsConfigured && (
                  <button
                    type="button"
                    disabled={testingSms}
                    onClick={() => void handleTestSmsBalance()}
                    className="rounded-[10px] bg-[#EEF1F6] px-3 py-1.5 text-xs font-bold text-[#0B2239] hover:bg-slate-200 disabled:opacity-50"
                  >
                    {testingSms ? 'Checking...' : 'Check balance'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Driver live alerts &amp; push
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Active real-time transport:{' '}
                  {status?.notifications.realtimeDriverEvents ??
                    'SSE (/api/v1/trips/events)'}
                </small>
              </div>
              <span className="rounded-full bg-[#EEF1F6] px-3 py-1 text-xs font-bold text-[#0B2239] whitespace-nowrap">
                {status?.notifications.pushConfigured
                  ? 'Push active'
                  : 'SSE active · FCM not configured'}
              </span>
            </div>
          </div>
        )}

        {activeTab === 'System Health' && (
          <div className="divide-y divide-[#E5E9F0]">
            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">API server</div>
                <small className="block text-xs text-[#5F6B7D]">
                  Handles app requests (NODE_ENV=
                  {status?.health.nodeEnv ?? 'development'})
                </small>
              </div>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 whitespace-nowrap">
                {status?.health.apiHealthy ? 'Healthy' : 'Unavailable'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">Database</div>
                <small className="block text-xs text-[#5F6B7D]">
                  Stores all records (TiDB / Prisma)
                </small>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${
                  status?.health.dbHealthy
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {status?.health.dbHealthy ? 'Healthy' : 'Unreachable'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Failed webhooks (24h)
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Payment notifications failed or ignored in last 24 hours
                </small>
              </div>
              <span className="rounded-full bg-[#EEF1F6] px-3 py-1 text-xs font-bold text-[#0B2239] whitespace-nowrap">
                {status?.health.failedWebhooksLast24h ?? 0}
              </span>
            </div>
          </div>
        )}

        {activeTab === 'Backups' && (
          <div className="divide-y divide-[#E5E9F0]">
            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Backup provider
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  {status?.backups.scheduleNote ??
                    'Managed automated snapshots in TiDB Cloud console'}
                </small>
              </div>
              <span className="rounded-full bg-[#EEF1F6] px-3 py-1 text-xs font-bold text-[#0B2239] whitespace-nowrap">
                {status?.backups.provider ?? 'TiDB Cloud Serverless'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-semibold text-[#0B2239]">
                  Last restore test
                </div>
                <small className="block text-xs text-[#5F6B7D]">
                  Proves the backup works
                </small>
              </div>
              <span className="rounded-full bg-[#EEF1F6] px-3 py-1 text-xs font-bold text-[#0B2239] whitespace-nowrap">
                {status?.backups.lastRestoreVerified ?? 'Not recorded'}
              </span>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Save / Reset Actions (Editable tabs only) */}
      {isEditableTab && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={saving || !anyDirty}
            onClick={handleRequestSave}
            className="rounded-[10px] bg-[#0B2239] px-4.5 py-2.5 text-sm font-bold text-white hover:bg-[#133556] disabled:cursor-default disabled:opacity-40"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
          <button
            type="button"
            disabled={saving || !currentTabDirty}
            onClick={handleReset}
            className="rounded-[10px] bg-[#EEF1F6] px-4.5 py-2.5 text-sm font-bold text-[#0B2239] hover:bg-slate-200 disabled:cursor-default disabled:opacity-40"
          >
            Reset
          </button>
          {savedConfig?.updatedAt && !anyDirty && (
            <span className="text-xs text-[#5F6B7D]">
              Last saved: {formatAddisDate(savedConfig.updatedAt, lang)}
            </span>
          )}
        </div>
      )}

      {/* Password Confirmation Modal for Sensitive Settings */}
      {pwModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2239]/60 p-4"
          onClick={() => setPwModalOpen(false)}
        >
          <form
            onSubmit={handleConfirmPasswordSubmit}
            className="w-full max-w-[380px] rounded-[14px] bg-white p-6 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0B2239]">
                Confirm this change
              </h3>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#5F6B7D]">
              This is a sensitive setting. Re-enter your System Admin password.
            </p>
            <input
              type="password"
              autoFocus
              aria-label="Password"
              placeholder="Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-[#CBD3DF] px-3 py-2 text-sm text-[#0B2239] outline-none focus:border-[#0B2239]"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="rounded-[10px] bg-[#0B2239] px-4 py-2 text-xs font-bold text-white hover:bg-[#133556] disabled:opacity-50"
              >
                {saving ? 'Confirming...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="rounded-[10px] bg-[#EEF1F6] px-4 py-2 text-xs font-bold text-[#0B2239] hover:bg-slate-200"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
