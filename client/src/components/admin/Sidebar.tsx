import {
  ArrowLeftRight,
  Banknote,
  FileText,
  Home,
  LayoutDashboard,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { LOGO_SRC } from '../../lib/api';
import type { StaffPermission, StaffRole } from '../../types';

export type AdminPage =
  | 'dashboard'
  | 'campaigns'
  | 'drivers'
  | 'transactions'
  | 'withdrawals'
  | 'refunds'
  | 'users'
  | 'profile'
  | 'settings'
  | 'audit-logs';

interface SidebarProps {
  current: AdminPage;
  adminRole?: StaffRole;
  permissions?: StaffPermission[];
  onNavigate: (page: AdminPage) => void;
  onGoHome: () => void;
  open: boolean;
  onClose: () => void;
}

const ROLE_BADGE_LABELS: Record<StaffRole, string> = {
  SUPER_ADMIN: 'System Admin',
  CEO: 'CEO',
  OPERATIONS: 'Operational Officer',
  FINANCE: 'Finance Officer',
};

const ROLE_BADGE_CLASSES: Record<StaffRole, string> = {
  SUPER_ADMIN: 'bg-amber-100 text-amber-900',
  CEO: 'bg-purple-100 text-purple-900',
  OPERATIONS: 'bg-sky-100 text-sky-900',
  FINANCE: 'bg-emerald-100 text-emerald-900',
};

const NAV_ITEMS: Array<{
  id: AdminPage;
  label: string;
  icon: typeof LayoutDashboard;
  anyOf?: StaffPermission[];
}> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      anyOf: ['DASHBOARD_VIEW'],
    },
    {
      id: 'campaigns',
      label: 'Campaigns',
      icon: Trophy,
      anyOf: ['CAMPAIGNS_VIEW'],
    },
    {
      id: 'drivers',
      label: 'Drivers',
      icon: Users,
      anyOf: ['DRIVERS_VIEW'],
    },
    {
      id: 'transactions',
      label: 'Transactions',
      icon: ArrowLeftRight,
      anyOf: ['TRANSACTIONS_VIEW'],
    },
    {
      id: 'withdrawals',
      label: 'Withdrawals',
      icon: Banknote,
      anyOf: ['WITHDRAWALS_RECONCILE'],
    },
    {
      id: 'refunds',
      label: 'Refunds',
      icon: RotateCcw,
      anyOf: ['REFUNDS_REQUEST', 'REFUNDS_APPROVE'],
    },
    {
      id: 'users',
      label: 'Users & Staff',
      icon: ShieldCheck,
      anyOf: ['STAFF_MANAGE', 'PASSENGERS_VIEW'],
    },
    {
      id: 'profile',
      label: 'Profile',
      icon: User,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      anyOf: ['SETTINGS_MANAGE', 'FINANCIAL_SETTINGS_MANAGE'],
    },
    {
      id: 'audit-logs',
      label: 'Audit Logs',
      icon: FileText,
      anyOf: ['AUDIT_LOGS_VIEW'],
    },
  ];

// Task-exclusive sidebar tabs per staff role:
// Tasks owned by other roles appear as short reports on Dashboard instead of tabs.
export const OWNED_TABS_BY_ROLE: Record<StaffRole, AdminPage[]> = {
  OPERATIONS: ['dashboard', 'drivers', 'campaigns', 'users', 'profile'],
  FINANCE: ['dashboard', 'transactions', 'withdrawals', 'refunds', 'settings', 'profile'],
  SUPER_ADMIN: ['dashboard', 'users', 'audit-logs', 'settings', 'profile'],
  CEO: ['dashboard', 'profile'],
};

export function Sidebar({
  current,
  adminRole = 'SUPER_ADMIN',
  permissions = [],
  onNavigate,
  onGoHome,
  open,
  onClose,
}: SidebarProps) {
  const ownedTabs = new Set(OWNED_TABS_BY_ROLE[adminRole] ?? ['dashboard', 'profile']);
  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!ownedTabs.has(item.id)) return false;
    if (!item.anyOf || item.anyOf.length === 0) return true;
    return item.anyOf.some((p) => permissions.includes(p));
  });

  const canManageStaff = permissions.includes('STAFF_MANAGE');

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-full w-68 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:shrink-0 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_SRC}
              alt="TarifPay"
              className="h-10 w-auto object-contain"
            />
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${ROLE_BADGE_CLASSES[adminRole] ?? 'bg-amber-100 text-amber-900'
                }`}
            >
              {ROLE_BADGE_LABELS[adminRole] ?? 'Staff'}
            </span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
          {visibleItems.map(({ id, label, icon: Icon }) => {
            const active = current === id;
            const resolvedLabel =
              id === 'users' && !canManageStaff ? 'Passengers' : label;
            return (
              <button
                key={id}
                onClick={() => {
                  onNavigate(id);
                  onClose();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${active
                  ? 'bg-[#FDB82B] text-[#2B1D00] shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
              >
                <Icon className="h-4.5 w-4.5" />
                {resolvedLabel}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-100 p-4">
          <button
            onClick={onGoHome}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Home className="h-3.5 w-3.5" />
            Landing Page
          </button>
        </div>
      </aside>
    </>
  );
}
