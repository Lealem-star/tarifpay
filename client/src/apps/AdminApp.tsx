import { Menu } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminPage, Sidebar } from '../components/admin/Sidebar';
import {
  adminApiRequest,
  getAdminToken,
  setAdminToken,
} from '../lib/api';
import { DriversPage } from '../pages/admin/DriversPage';
import { LoginPage } from '../pages/admin/LoginPage';
import { OverviewPage } from '../pages/admin/OverviewPage';
import { RoutesPage } from '../pages/admin/RoutesPage';
import { TransactionsPage } from '../pages/admin/TransactionsPage';
import { TripsPage } from '../pages/admin/TripsPage';
import type { AdminUser } from '../types';

interface AdminAppProps {
  onGoHome: () => void;
}

export function AdminApp({ onGoHome }: AdminAppProps) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState<AdminPage>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
          src="./tarifpay_logo.png"
          alt="TarifPay"
          className="h-16 w-auto object-contain"
        />
        <div className="text-sm font-medium text-slate-500">
          Loading TarifPay Admin...
        </div>
      </div>
    );
  }

  if (!admin) {
    return <LoginPage onLogin={setAdmin} onGoHome={onGoHome} />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        current={page}
        onNavigate={setPage}
        adminEmail={admin.email}
        onLogout={logout}
        onGoHome={onGoHome}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <img
              src="./tarifpay_logo.png"
              alt="TarifPay"
              className="h-8 w-auto object-contain"
            />
            <span className="font-display text-sm font-bold text-slate-800">
              Admin
            </span>
          </div>
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg border border-slate-200 p-2 text-slate-700"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {page === 'overview' && <OverviewPage />}
          {page === 'drivers' && <DriversPage />}
          {page === 'trips' && <TripsPage />}
          {page === 'transactions' && <TransactionsPage />}
          {page === 'routes' && <RoutesPage />}
        </main>
      </div>
    </div>
  );
}
