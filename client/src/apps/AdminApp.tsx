import { Languages, LogOut, Menu, Settings, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AdminPage, OWNED_TABS_BY_ROLE, Sidebar } from '../components/admin/Sidebar';
import {
  adminApiRequest,
  getAdminToken,
  LOGO_SRC,
  setAdminToken,
} from '../lib/api';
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
import type {
  AdminUser,
  Lang,
  StaffPermission,
  StaffRole,
} from '../types';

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
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [localPage, setLocalPage] = useState<AdminPage>(adminPage ?? 'dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const page = adminPage ?? localPage;

  function selectPage(next: AdminPage) {
    setLocalPage(next);
    onSelectPage?.(next);
  }

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      setChecking(false);
      return;
    }
    adminApiRequest<{ admin: AdminUser }>('/admin/me')
      .then((res) => setAdmin(res.admin))
      .catch(() => setAdminToken(null))
      .finally(() => setChecking(false));
  }, []);

  function logout() {
    setAdminToken(null);
    setAdmin(null);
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
    return <LoginPage onLogin={setAdmin} onGoHome={onGoHome} />;
  }

  const staffRole: StaffRole = admin.adminRole ?? 'SUPER_ADMIN';
  const permissions: StaffPermission[] = admin.permissions ?? [];
  const ownedTabs = OWNED_TABS_BY_ROLE[staffRole] ?? ['dashboard', 'settings'];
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
    <div className="flex h-dvh overflow-hidden bg-slate-50">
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
            {onToggleLang && (
              <button
                type="button"
                onClick={onToggleLang}
                aria-label={
                  lang === 'en' ? 'Switch language to Amharic' : 'Switch language to English'
                }
                title={
                  lang === 'en' ? 'Language: English (switch to አማርኛ)' : 'ቋንቋ: አማርኛ (ወደ English ቀይር)'
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
              >
                <Languages className="h-3.5 w-3.5 text-amber-600" />
                <span>{lang === 'en' ? 'EN' : 'አማ'}</span>
              </button>
            )}

            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Super Admin profile menu"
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
                  <ProfilePage admin={admin} onAdminUpdated={setAdmin} />
                )}
                {page === 'settings' && (
                  <SettingsPage
                    admin={admin}
                    permissions={permissions}
                    lang={lang}
                    onToggleLang={onToggleLang}
                  />
                )}
                {page === 'audit-logs' && <AuditLogsPage lang={lang} />}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
