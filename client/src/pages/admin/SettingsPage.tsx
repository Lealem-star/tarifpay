import {
  AlertTriangle,
  CheckCircle2,
  Languages,
  Percent,
  Save,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { adminApiRequest } from '../../lib/api';
import type {
  AdminUser,
  CommissionConfig,
  Lang,
  StaffPermission,
} from '../../types';

interface SettingsPageProps {
  admin: AdminUser;
  permissions?: StaffPermission[];
  lang?: Lang;
  onToggleLang?: () => void;
}

export function SettingsPage({
  admin,
  permissions,
  lang = 'en',
  onToggleLang,
}: SettingsPageProps) {
  const canManageSettings =
    permissions?.includes('SETTINGS_MANAGE') ??
    admin.adminRole === 'SUPER_ADMIN';

  const [commissionConfig, setCommissionConfig] =
    useState<CommissionConfig | null>(null);
  const [commissionPercent, setCommissionPercent] = useState('0.00');
  const [addispaySharePercent, setAddispaySharePercent] = useState('50.00');
  const [tarifpaySharePercent, setTarifpaySharePercent] = useState('50.00');
  const [withdrawalsEnabled, setWithdrawalsEnabled] = useState(false);
  const [minWithdrawalBirr, setMinWithdrawalBirr] = useState('50.00');
  const [maxWithdrawalBirr, setMaxWithdrawalBirr] = useState('25000.00');
  const [dailyWithdrawalLimitBirr, setDailyWithdrawalLimitBirr] =
    useState('50000.00');
  const [loadingCommission, setLoadingCommission] = useState(false);
  const [savingCommission, setSavingCommission] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCommission = useCallback(async () => {
    if (!canManageSettings) return;
    setLoadingCommission(true);
    try {
      const res = await adminApiRequest<{ config: CommissionConfig }>(
        '/admin/commission-config',
      );
      setCommissionConfig(res.config);
      setCommissionPercent(res.config.commissionPercent.toFixed(2));
      setAddispaySharePercent(res.config.addispaySharePercent.toFixed(2));
      setTarifpaySharePercent(res.config.tarifpaySharePercent.toFixed(2));
      setWithdrawalsEnabled(res.config.withdrawalsEnabled);
      setMinWithdrawalBirr(res.config.minWithdrawalBirr.toFixed(2));
      setMaxWithdrawalBirr(res.config.maxWithdrawalBirr.toFixed(2));
      setDailyWithdrawalLimitBirr(res.config.dailyWithdrawalLimitBirr.toFixed(2));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load commission config',
      );
    } finally {
      setLoadingCommission(false);
    }
  }, [canManageSettings]);

  useEffect(() => {
    void loadCommission();
  }, [loadCommission]);

  async function handleSaveCommission(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const addispayNum = Number(addispaySharePercent);
    const tarifpayNum = Number(tarifpaySharePercent);
    if (
      !Number.isFinite(addispayNum) ||
      !Number.isFinite(tarifpayNum) ||
      Math.round(addispayNum * 100) + Math.round(tarifpayNum * 100) !== 10000
    ) {
      setError('AddisPay share and TarifPay share must total exactly 100.00%.');
      return;
    }

    setSavingCommission(true);
    try {
      const res = await adminApiRequest<{ config: CommissionConfig }>(
        '/admin/commission-config',
        {
          method: 'PATCH',
          body: JSON.stringify({
            commissionPercent,
            addispaySharePercent,
            tarifpaySharePercent,
            withdrawalsEnabled,
            minWithdrawalBirr,
            maxWithdrawalBirr,
            dailyWithdrawalLimitBirr,
          }),
        },
      );
      setCommissionConfig(res.config);
      setCommissionPercent(res.config.commissionPercent.toFixed(2));
      setAddispaySharePercent(res.config.addispaySharePercent.toFixed(2));
      setTarifpaySharePercent(res.config.tarifpaySharePercent.toFixed(2));
      setWithdrawalsEnabled(res.config.withdrawalsEnabled);
      setMinWithdrawalBirr(res.config.minWithdrawalBirr.toFixed(2));
      setMaxWithdrawalBirr(res.config.maxWithdrawalBirr.toFixed(2));
      setDailyWithdrawalLimitBirr(res.config.dailyWithdrawalLimitBirr.toFixed(2));
      setNotice(
        'Platform commission agreement and withdrawal limits updated.',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update commission agreement',
      );
    } finally {
      setSavingCommission(false);
    }
  }

  function handleAddispayShareChange(val: string) {
    setAddispaySharePercent(val);
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0 && n <= 100) {
      setTarifpaySharePercent(((10000 - Math.round(n * 100)) / 100).toFixed(2));
    }
  }

  const sampleGross = 100;
  const sampleCommRate = Math.max(0, Math.min(100, Number(commissionPercent) || 0));
  const sampleAddisRate = Math.max(0, Math.min(100, Number(addispaySharePercent) || 0));
  const sampleCommCents = Math.round(
    (sampleGross * 100 * Math.round(sampleCommRate * 100)) / 10000,
  );
  const sampleAddisCents = Math.round(
    (sampleCommCents * Math.round(sampleAddisRate * 100)) / 10000,
  );
  const sampleTarifCents = sampleCommCents - sampleAddisCents;
  const sampleDriverCents = sampleGross * 100 - sampleCommCents;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          {canManageSettings
            ? 'Configure workspace preferences, platform commission rules, and withdrawal controls'
            : 'Manage workspace preferences and view active portal configuration'}
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="max-w-3xl space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-amber-600" />
            <span>Workspace Preferences</span>
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Adjust your display language and general portal preferences.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <div className="text-xs font-bold text-slate-800">
                Portal Display Language
              </div>
              <div className="text-[11px] text-slate-500">
                Current: {lang === 'am' ? 'አማርኛ (Amharic)' : 'English (EN)'}
              </div>
            </div>
            {onToggleLang && (
              <button
                type="button"
                onClick={onToggleLang}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Languages className="h-3.5 w-3.5 text-amber-600" />
                <span>
                  {lang === 'am' ? 'Switch to English' : 'Switch to አማርኛ'}
                </span>
              </button>
            )}
          </div>
        </div>

        {canManageSettings && (
          <form
            onSubmit={handleSaveCommission}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Percent className="h-4 w-4 text-amber-600" />
                <span>Commission Agreement &amp; Withdrawal Rules</span>
              </h3>
              {loadingCommission ? (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-500">
                  Loading...
                </span>
              ) : commissionConfig?.isConfigured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Not Configured (Live Payments Blocked)
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-slate-500">
              Set total platform commission and the AddisPay / TarifPay revenue share (must equal 100.00%).
              Rates are snapshotted onto each fare transaction using HALF_UP 2-decimal rounding.
            </p>

            <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Total Commission (%) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  required
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  AddisPay Share of Commission (%) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  required
                  value={addispaySharePercent}
                  onChange={(e) => handleAddispayShareChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  TarifPay Share of Commission (%) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  required
                  value={tarifpaySharePercent}
                  onChange={(e) => setTarifpaySharePercent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <strong>Example on 100.00 ETB Fare:</strong> Driver net{' '}
              <strong className="text-emerald-700">
                {(sampleDriverCents / 100).toFixed(2)} ETB
              </strong>{' '}
              · Total commission{' '}
              <strong>{(sampleCommCents / 100).toFixed(2)} ETB</strong>{' '}
              (AddisPay{' '}
              <strong>{(sampleAddisCents / 100).toFixed(2)} ETB</strong> + TarifPay{' '}
              <strong>{(sampleTarifCents / 100).toFixed(2)} ETB</strong>)
            </div>

            <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Min Withdrawal (ETB) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={minWithdrawalBirr}
                  onChange={(e) => setMinWithdrawalBirr(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Max Single Withdrawal (ETB) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={maxWithdrawalBirr}
                  onChange={(e) => setMaxWithdrawalBirr(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Daily Withdrawal Limit (ETB) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={dailyWithdrawalLimitBirr}
                  onChange={(e) => setDailyWithdrawalLimitBirr(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
            </div>

            <label className="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div>
                <div className="font-bold text-slate-800">
                  Global Driver Withdrawals Enabled
                </div>
                <div className="text-[11px] text-slate-500">
                  Emergency stop switch to pause or allow new driver withdrawal requests
                </div>
              </div>
              <input
                type="checkbox"
                checked={withdrawalsEnabled}
                onChange={(e) => setWithdrawalsEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#0B2239]"
              />
            </label>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingCommission}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FDB82B] px-4 py-2 text-xs font-extrabold text-[#2B1D00] shadow-xs transition hover:bg-[#f0aa1e] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {savingCommission
                    ? 'Saving Agreement...'
                    : 'Save Commission Agreement'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
