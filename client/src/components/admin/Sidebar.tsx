import {
  ArrowLeftRight,
  Car,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import { LOGO_SRC } from '../../lib/api';

export type AdminPage = 'overview' | 'drivers' | 'trips' | 'transactions' | 'routes';

interface SidebarProps {
  current: AdminPage;
  onNavigate: (page: AdminPage) => void;
  adminEmail: string;
  onLogout: () => void;
  onGoHome: () => void;
  open: boolean;
  onClose: () => void;
}

const NAV_ITEMS: Array<{ id: AdminPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'drivers', label: 'Drivers', icon: Users },
  { id: 'trips', label: 'Trips', icon: Car },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'routes', label: 'Routes', icon: MapPin },
];

export function Sidebar({
  current,
  onNavigate,
  adminEmail,
  onLogout,
  onGoHome,
  open,
  onClose,
}: SidebarProps) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_SRC}
              alt="TarifPay"
              className="h-10 w-auto object-contain"
            />
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
              Admin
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

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = current === id;
            return (
              <button
                key={id}
                onClick={() => {
                  onNavigate(id);
                  onClose();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-[#FDB82B] text-[#2B1D00] shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-100 p-4">
          <div className="rounded-xl bg-slate-50 p-3 text-xs">
            <div className="truncate font-semibold text-slate-700">{adminEmail}</div>
            <div className="mt-1 flex items-center gap-1.5 text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Online</span>
            </div>
          </div>
          <button
            onClick={onGoHome}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Home className="h-3.5 w-3.5" />
            Landing Page
          </button>
          <button
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
