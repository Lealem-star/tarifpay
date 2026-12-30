import { Bell, LogOut, Menu, Settings, User } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPage, OWNED_TABS_BY_ROLE, Sidebar } from '../components/admin/Sidebar';
import { SystemSettingsView } from '../components/admin/SystemSettingsView';
import { getAdminToken, LOGO_SRC, setAdminToken } from '../lib/api';
import { AuditLogsPage } from '../pages/admin/AuditLogsPage';
import { CampaignsPage } from '../pages/admin/CampaignsPage';
import { DriversPage } from '../pages/admin/DriversPage';
import { LoginPage } from '../pages/admin/LoginPage';
import { OverviewPage } from '../pages/admin/OverviewPage';
import { ProfilePage } from '../pages/admin/ProfilePage';
import { RefundsPage } from '../pages/admin/RefundsPage';
import { SettingsPage } from '../pages/admin/SettingsPage';
import { TransactionsPage } from '../pages/admin/TransactionsPage';
import { UsersPage } from '../pages/admin/UsersPage';
import { WithdrawalsPage } from '../pages/admin/WithdrawalsPage';
import {
  tarifpayApi,
  useGetAdminMeQuery,
  useGetAdminOverviewQuery,
} from '../store/api/tarifpayApi';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  logoutAdmin,
  setAdmin,
  setAdminChecking,
} from '../store/slices/authSlice';
import { setPortalTheme } from '../store/slices/uiSlice';
import type {
  Lang,
  PortalTheme,
  StaffPermission,
  StaffRole,
} from '../types';

function getSystemDarkPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

interface AdminAppProps {
  adminPage?: AdminPage;
  onSelectPage?: (page: AdminPage) => void;
  onGoHome: () => void;
  lang?: Lang;
  onToggleLang?: () => void;
}

const ROLE_DISPLAY: Record<StaffRole, { en: string; am: string }> = {
  SUPER_ADMIN: { en: 'System Admin', am: 'የስርዓት አስተዳዳሪ' },
  CEO: { en: 'CEO', am: 'ዋና ሥራ አስፈጻሚ' },
  OPERATIONS: { en: 'Operational Officer', am: 'የኦፕሬሽን ባለሙያ' },
  FINANCE: { en: 'Finance Officer', am: 'የፋይናንስ ባለሙያ' },
};

const PAGE_REQUIRED_PERMISSIONS: Partial<Record<AdminPage, StaffPermission[]>> = {
  dashboard: ['DASHBOARD_VIEW'],
  campaigns: ['CAMPAIGNS_VIEW'],
  drivers: ['DRIVERS_VIEW'],
  transactions: ['TRANSACTIONS_VIEW'],
  withdrawals: ['WITHDRAWALS_RECONCILE'],
  refunds: ['REFUNDS_REQUEST', 'REFUNDS_APPROVE'],
  users: ['STAFF_MANAGE', 'PASSENGERS_VIEW'],
  settings: ['SETTINGS_MANAGE', 'FINANCIAL_SETTINGS_MANAGE'],
  'audit-logs': ['AUDIT_LOGS_VIEW'],
};

const PAGE_TITLES: Record<AdminPage, { en: string; am: string }> = {
  dashboard: { en: 'Dashboard', am: 'ዳሽቦርድ' },
  campaigns: { en: 'Campaigns', am: 'ዘመቻዎች' },
  drivers: { en: 'Drivers', am: 'አሽከርካሪዎች' },
  transactions: { en: 'Transactions', am: 'ግብይቶች' },
  withdrawals: { en: 'Withdrawals', am: 'የገንዘብ ወጪዎች' },
  refunds: { en: 'Refunds', am: 'ተመላሽ ክፍያዎች' },
  users: { en: 'Users & Staff', am: 'ተጠቃሚዎች እና ሰራተኞች' },
  profile: { en: 'Profile', am: 'መገለጫ' },
  settings: { en: 'Settings', am: 'ቅንብሮች' },
  'audit-logs': { en: 'Audit Logs', am: 'የኦዲት መዝገቦች' },
};

export function AdminApp({
  adminPage,
  onSelectPage,
  onGoHome,
  lang = 'en',
  onToggleLang,
}: AdminAppProps) {
  const dispatch = useAppDispatch();
  const admin = useAppSelector((s) => s.auth.admin);
  const checking = useAppSelector((s) => s.auth.adminChecking);
  const portalTheme = useAppSelector((s) => s.ui.portalTheme);

  const [localPage, setLocalPage] = useState<AdminPage>(adminPage ?? 'dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDarkPreferred);

  const hasToken = Boolean(getAdminToken());
  const {
    data: meData,
    isError: meError,
  } = useGetAdminMeQuery(undefined, {
    skip: !hasToken || Boolean(admin),
  });

  useEffect(() => {
    if (!hasToken) {
      if (checking) dispatch(setAdminChecking(false));
      return;
    }
    if (meData?.admin) {
      dispatch(setAdmin(meData.admin));
    } else if (meError) {
      setAdminToken(null);
      dispatch(setAdmin(null));
    }
  }, [hasToken, checking, meData, meError, dispatch]);

  const {
    data: overviewData,
    isFetching: notifLoading,
    refetch: refetchOverview,
  } = useGetAdminOverviewQuery(undefined, {
    skip: !admin,
  });

  const overviewStats = overviewData?.stats ?? null;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemDark(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const changePortalTheme = useCallback(
    (next: PortalTheme) => {
      dispatch(setPortalTheme(next));
    },
    [dispatch],
  );

  const resolvedPortalTheme: 'light' | 'dark' =
    portalTheme === 'system' ? (systemDark ? 'dark' : 'light') : portalTheme;

  const page = adminPage ?? localPage;

  function selectPage(next: AdminPage) {
    setLocalPage(next);
    onSelectPage?.(next);
  }

  const refreshNotifications = useCallback(async () => {
    if (!getAdminToken() || !admin) return;
    try {
      await refetchOverview();
    } catch {
      // Keep last known stats if overview fetch fails transiently
    }
  }, [admin, refetchOverview]);

  useEffect(() => {
    if (!profileMenuOpen && !notifMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setNotifMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
        setNotifMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen, notifMenuOpen]);

  function logout() {
    dispatch(logoutAdmin());
    dispatch(tarifpayApi.util.resetApiState());
  }

  if (checking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">
        <img
          src={LOGO_SRC}
          alt="TarifPay"
          className="h-16 w-auto object-contain"
        />
        <div className="text-sm font-medium text-slate-500">
          Loading TarifPay Super Admin...
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <LoginPage
        onLogin={(loggedIn) => dispatch(setAdmin(loggedIn))}
        onGoHome={onGoHome}
      />
    );
  }

  const staffRole: StaffRole = admin.adminRole ?? 'SUPER_ADMIN';
  const permissions: StaffPermission[] = admin.permissions ?? [];
  const ownedTabs = OWNED_TABS_BY_ROLE[staffRole] ?? ['dashboard', 'profile'];
  const requiredPerms = PAGE_REQUIRED_PERMISSIONS[page];
  const hasPageAccess =
    ownedTabs.includes(page) &&
    (!requiredPerms || requiredPerms.some((p) => permissions.includes(p)));

  const displayName = admin.fullName?.trim() || ROLE_DISPLAY[staffRole].en;
  const fallbackIdent = (admin.phone || admin.email || 'ST').slice(0, 2).toUpperCase();
  const adminInitials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || fallbackIdent;

  return (
    <div
      data-portal-theme={resolvedPortalTheme}
      className="tp-portal-shell flex h-dvh overflow-hidden bg-slate-50"
    >
      <Sidebar
        current={page}
        adminRole={staffRole}
        permissions={permissions}
        onNavigate={selectPage}
        onGoHome={onGoHome}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img
              src={LOGO_SRC}
              alt="TarifPay"
              className="h-8 w-auto object-contain"
            />
            <span className="font-display text-sm font-bold text-slate-800">
              {ROLE_DISPLAY[staffRole][lang]}
            </span>
          </div>

          <div className="hidden items-center gap-2 lg:flex">
            <span className="text-sm font-semibold text-slate-800">
              {PAGE_TITLES[page][lang]}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-3">
            {(() => {
              const notifications: Array<{
                id: string;
                title: string;
                detail: string;
                targetPage: AdminPage;
                tone: 'amber' | 'rose' | 'sky';
              }> = [];

              if (overviewStats) {
                if (
                  (overviewStats.pendingDrivers ?? 0) > 0 &&
                  permissions.includes('DRIVERS_VIEW')
                ) {
                  notifications.push({
                    id: 'pending-drivers',
                    title: `${overviewStats.pendingDrivers} driver verification pending`,
                    detail: 'Review driver vehicle and license verification.',
                    targetPage: ownedTabs.includes('drivers') ? 'drivers' : 'dashboard',
                    tone: 'sky',
                  });
                }
                if (
                  (overviewStats.pendingWithdrawals ?? 0) > 0 &&
                  (permissions.includes('WITHDRAWALS_RECONCILE') ||
                    permissions.includes('FINANCIAL_SUMMARY_VIEW'))
                ) {
                  notifications.push({
                    id: 'pending-withdrawals',
                    title: `${overviewStats.pendingWithdrawals} pending withdrawal(s)`,
                    detail: 'Check withdrawal processing and reconciliation.',
                    targetPage: ownedTabs.includes('withdrawals')
                      ? 'withdrawals'
                      : 'dashboard',
                    tone: 'amber',
                  });
                }
                if (
                  (overviewStats.pendingRefundRequests ?? 0) > 0 &&
                  (permissions.includes('REFUNDS_REQUEST') ||
                    permissions.includes('REFUNDS_APPROVE'))
                ) {
                  notifications.push({
                    id: 'pending-refunds',
                    title: `${overviewStats.pendingRefundRequests} pending refund request(s)`,
                    detail: 'Refund request awaiting review or completion.',
                    targetPage: ownedTabs.includes('refunds') ? 'refunds' : 'dashboard',
                    tone: 'rose',
                  });
                }
                if (
                  (overviewStats.pendingCampaignApprovals ?? 0) > 0 &&
                  permissions.includes('CAMPAIGNS_VIEW')
                ) {
                  notifications.push({
                    id: 'pending-campaigns',
                    title: `${overviewStats.pendingCampaignApprovals} campaign(s) awaiting approval`,
                    detail: 'Review campaign legal authorization & schedule.',
                    targetPage: ownedTabs.includes('campaigns')
                      ? 'campaigns'
                      : 'dashboard',
                    tone: 'amber',
                  });
                }
                if (
                  overviewStats.commissionConfigured === false &&
                  (permissions.includes('FINANCIAL_SETTINGS_MANAGE') ||
                    permissions.includes('FINANCIAL_SUMMARY_VIEW'))
                ) {
                  notifications.push({
                    id: 'commission-unconfigured',
                    title: 'Commission rate not configured',
                    detail: 'Live AddisPay checkouts stay blocked until saved.',
                    targetPage: ownedTabs.includes('settings') ? 'settings' : 'dashboard',
                    tone: 'rose',
                  });
                }
              }

              return (
                <div className="relative" ref={notifMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !notifMenuOpen;
                      setNotifMenuOpen(next);
                      setProfileMenuOpen(false);
                      if (next) void refreshNotifications();
                    }}
                    aria-haspopup="menu"
                    aria-expanded={notifMenuOpen}
                    aria-label={lang === 'am' ? 'ማሳወቂያዎች' : 'Notifications'}
                    title={lang === 'am' ? 'ማሳወቂያዎች' : 'Notifications'}
                    className="relative flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <Bell className="h-4.5 w-4.5" />
                    {notifications.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
                        {notifications.length}
                      </span>
                    )}
                  </button>

                  {notifMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 z-50 mt-2 w-80 origin-top-right rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          {lang === 'am' ? 'ማሳወቂያዎች' : 'Notifications'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void refreshNotifications()}
                          className="text-[11px] font-bold text-amber-700 hover:underline"
                        >
                          {notifLoading ? 'Refreshing...' : 'Refresh'}
                        </button>
                      </div>

                      <div className="mt-1.5 max-h-72 space-y-1 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <div className="px-3 py-6 text-center text-xs text-slate-500">
                            {lang === 'am'
                              ? 'ምንም አዲስ ማሳወቂያ የለም።'
                              : 'All caught up — no pending alerts.'}
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                selectPage(n.targetPage);
                                setNotifMenuOpen(false);
                              }}
                              className="flex w-full flex-col gap-0.5 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${
                                    n.tone === 'rose'
                                      ? 'bg-rose-500'
                                      : n.tone === 'sky'
                                        ? 'bg-sky-500'
                                        : 'bg-amber-500'
                                  }`}
                                />
                                <span className="text-xs font-bold text-slate-900">
                                  {n.title}
                                </span>
                              </div>
                              <span className="pl-4 text-[11px] text-slate-500">
                                {n.detail}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((open) => !open);
                  setNotifMenuOpen(false);
                }}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Staff profile menu"
                title={displayName}
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-amber-400 ring-2 ring-amber-400/35 transition hover:bg-slate-800 hover:ring-amber-400 focus:outline-none focus:ring-amber-500"
              >
                {admin.profilePicture ? (
                  <img
                    src={admin.profilePicture}
                    alt={displayName}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <span>{adminInitials}</span>
                )}
                <span
                  className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                  aria-hidden="true"
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
                >
                  <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {displayName}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {admin.phone || admin.email}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      <span>
                        {ROLE_DISPLAY[staffRole][lang]} ·{' '}
                        {lang === 'am' ? 'መስመር ላይ' : 'Online'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        selectPage('profile');
                        setProfileMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <User className="h-4 w-4 text-slate-500" />
                      <span>
                        {lang === 'am' ? 'መገለጫ' : 'Profile'}
                      </span>
                    </button>

                    {ownedTabs.includes('settings') &&
                      (permissions.includes('SETTINGS_MANAGE') ||
                        permissions.includes('FINANCIAL_SETTINGS_MANAGE')) && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            selectPage('settings');
                            setProfileMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                          <Settings className="h-4 w-4 text-slate-500" />
                          <span>
                            {lang === 'am' ? 'ቅንብሮች' : 'Settings'}
                          </span>
                        </button>
                      )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4 text-rose-600" />
                      <span>{lang === 'am' ? 'ውጣ (Logout)' : 'Logout'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
            {!hasPageAccess ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
                <h2 className="text-base font-bold text-slate-900">
                  Access Restricted
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Your current role ({ROLE_DISPLAY[staffRole].en}) does not have permission to view this section.
                </p>
                <button
                  type="button"
                  onClick={() => selectPage('dashboard')}
                  className="mt-4 rounded-xl bg-[#0B2239] px-4 py-2 text-xs font-bold text-white"
                >
                  Return to Dashboard
                </button>
              </div>
            ) : (
              <>
                {page === 'dashboard' && (
                  <OverviewPage
                    lang={lang}
                    admin={admin}
                    adminRole={staffRole}
                    permissions={permissions}
                    onNavigateTab={selectPage}
                  />
                )}
                {page === 'campaigns' && (
                  <CampaignsPage lang={lang} permissions={permissions} />
                )}
                {page === 'drivers' && (
                  <DriversPage lang={lang} permissions={permissions} />
                )}
                {page === 'transactions' && (
                  <TransactionsPage lang={lang} permissions={permissions} />
                )}
                {page === 'withdrawals' && <WithdrawalsPage lang={lang} />}
                {page === 'refunds' && (
                  <RefundsPage
                    admin={admin}
                    permissions={permissions}
                    lang={lang}
                  />
                )}
                {page === 'users' && (
                  <UsersPage
                    admin={admin}
                    lang={lang}
                    permissions={permissions}
                  />
                )}
                {page === 'profile' && (
                  <ProfilePage
                    admin={admin}
                    onAdminUpdated={(updated) => dispatch(setAdmin(updated))}
                    portalTheme={portalTheme}
                    onChangePortalTheme={changePortalTheme}
                  />
                )}
                {page === 'settings' &&
                  (permissions.includes('FINANCIAL_SETTINGS_MANAGE') ? (
                    <SettingsPage
                      admin={admin}
                      permissions={permissions}
                      lang={lang}
                      onToggleLang={onToggleLang}
                    />
                  ) : (
                    <SystemSettingsView lang={lang} />
                  ))}
                {page === 'audit-logs' && <AuditLogsPage lang={lang} />}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
