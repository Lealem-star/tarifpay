import {
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { adminApiRequest, formatAddisDate, formatEtb } from '../../lib/api';
import type {
  AdminPassengerDetailResponse,
  AdminPassengerItem,
  AdminPassengersSummary,
  AdminUser,
  Lang,
  StaffPermission,
  StaffRole,
} from '../../types';

const ROLE_LABELS: Record<StaffRole, string> = {
  SUPER_ADMIN: 'System Admin',
  CEO: 'CEO',
  OPERATIONS: 'Operational Officer',
  FINANCE: 'Finance Officer',
};

const ROLE_BADGE_COLORS: Record<StaffRole, string> = {
  SUPER_ADMIN: 'bg-amber-100 text-amber-900',
  CEO: 'bg-purple-100 text-purple-800',
  OPERATIONS: 'bg-sky-100 text-sky-800',
  FINANCE: 'bg-emerald-100 text-emerald-800',
};

function formatDisplayPhone(phone: string | null): string {
  if (!phone) return '-';
  return phone.startsWith('+') ? phone : `+251${phone}`;
}

export function UsersPage({
  admin,
  lang = 'en',
  permissions = [],
}: {
  admin: AdminUser;
  lang?: Lang;
  permissions?: StaffPermission[];
}) {
  const canManageStaff = permissions.includes('STAFF_MANAGE');
  const canViewPassengers = permissions.includes('PASSENGERS_VIEW');

  const [subTab, setSubTab] = useState<'staff' | 'passengers' | 'matrix'>(
    canManageStaff ? 'staff' : 'passengers',
  );
  const [search, setSearch] = useState('');
  const [passengers, setPassengers] = useState<AdminPassengerItem[]>([]);
  const [passengerSummary, setPassengerSummary] =
    useState<AdminPassengersSummary | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [staffList, setStaffList] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Passenger detail modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [passengerDetail, setPassengerDetail] =
    useState<AdminPassengerDetailResponse | null>(null);
  const [detailTab, setDetailTab] = useState<'entries' | 'orders' | 'refunds'>(
    'entries',
  );

  // Create / Edit Staff modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<AdminUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('OPERATIONS');
  const [password, setPassword] = useState('');

  const loadPassengers = useCallback(async () => {
    if (!canViewPassengers) return;
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    const res = await adminApiRequest<{
      totalCount: number;
      summary?: AdminPassengersSummary;
      passengers: AdminPassengerItem[];
    }>(`/admin/passengers?${qs.toString()}`);
    setPassengers(res.passengers);
    setTotalCount(res.totalCount);
    setPassengerSummary(res.summary ?? null);
  }, [canViewPassengers, search]);

  async function openPassengerDetail(passengerId: string) {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setPassengerDetail(null);
    setDetailTab('entries');
    try {
      const res = await adminApiRequest<AdminPassengerDetailResponse>(
        `/admin/passengers/${passengerId}`,
      );
      setPassengerDetail(res);
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Failed to load passenger details',
      );
    } finally {
      setDetailLoading(false);
    }
  }

  const loadStaff = useCallback(async () => {
    if (!canManageStaff) return;
    const res = await adminApiRequest<{ staff: AdminUser[] }>('/admin/staff');
    setStaffList(res.staff);
  }, [canManageStaff]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([loadPassengers(), loadStaff()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [loadPassengers, loadStaff]);

  useEffect(() => {
    const timer = setTimeout(() => void loadAll(), 200);
    return () => clearTimeout(timer);
  }, [loadAll]);

  function openCreateStaff() {
    setEditingStaff(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setRole('OPERATIONS');
    setPassword('');
    setModalOpen(true);
  }

  function openEditStaff(s: AdminUser) {
    setEditingStaff(s);
    setFullName(s.fullName ?? '');
    setPhone(s.phone ?? '');
    setEmail(s.email ?? '');
    setRole(s.adminRole ?? 'OPERATIONS');
    setPassword('');
    setModalOpen(true);
  }

  async function handleSaveStaff(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (editingStaff?.id) {
        await adminApiRequest(`/admin/staff/${editingStaff.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            phone: phone.trim(),
            email: email.trim() || null,
            role,
            ...(password.trim() ? { newPassword: password.trim() } : {}),
          }),
        });
        setNotice(`Updated staff account for ${fullName.trim()}.`);
      } else {
        await adminApiRequest('/admin/staff', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            phone: phone.trim(),
            email: email.trim() || null,
            role,
            password,
          }),
        });
        setNotice(`Created ${ROLE_LABELS[role]} account for ${fullName.trim()}.`);
      }
      setModalOpen(false);
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save staff account');
    } finally {
      setBusy(false);
    }
  }

  async function toggleStaffActive(s: AdminUser) {
    if (!s.id) return;
    const nextActive = s.isActive === false;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await adminApiRequest(`/admin/staff/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setNotice(
        `${s.fullName ?? s.phone} ${nextActive ? 'activated' : 'deactivated'}.`,
      );
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {canManageStaff ? 'Users & Staff Access' : 'Passengers'}
          </h1>
          <p className="text-sm text-slate-500">
            {canManageStaff
              ? 'Manage TarifPay Staff roles, review User Types, and view registered passengers'
              : 'Assist passengers and inspect passenger trip records'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {canManageStaff && (
            <button
              type="button"
              onClick={openCreateStaff}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FDB82B] px-4 py-2 text-xs font-extrabold text-[#2B1D00] shadow-xs hover:bg-[#f0aa1e]"
            >
              <Plus className="h-4 w-4" />
              Add Staff Member
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {canManageStaff && (
          <button
            type="button"
            onClick={() => setSubTab('staff')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === 'staff'
                ? 'bg-[#0B2239] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Staff Team ({staffList.length})
          </button>
        )}

        {canViewPassengers && (
          <button
            type="button"
            onClick={() => setSubTab('passengers')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === 'passengers'
                ? 'bg-[#FDB82B] text-[#2B1D00]'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Passengers ({totalCount})
          </button>
        )}

        {canManageStaff && (
          <button
            type="button"
            onClick={() => setSubTab('matrix')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === 'matrix'
                ? 'bg-[#0B2239] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            User Types &amp; Permissions
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* Staff Team Tab */}
      {subTab === 'staff' && canManageStaff && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3.5">Staff Member</th>
                  <th className="px-4 py-3.5">Phone</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Last Login</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && staffList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Loading staff accounts...
                    </td>
                  </tr>
                ) : staffList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      No staff accounts found
                    </td>
                  </tr>
                ) : (
                  staffList.map((s) => {
                    const sRole = s.adminRole ?? 'OPERATIONS';
                    const isSelf = s.id === admin.id;
                    return (
                      <tr key={s.id ?? s.phone} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">
                            {s.fullName || 'Staff Member'}
                            {isSelf && (
                              <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                You
                              </span>
                            )}
                          </div>
                          {s.email && (
                            <div className="text-xs text-slate-500">{s.email}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                          {s.phone ?? '-'}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              ROLE_BADGE_COLORS[sRole]
                            }`}
                          >
                            {ROLE_LABELS[sRole]}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              s.isActive !== false
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {s.isActive !== false ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {s.lastLoginAt
                            ? formatAddisDate(s.lastLoginAt, lang)
                            : 'Never'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openEditStaff(s)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleStaffActive(s)}
                                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                                  s.isActive !== false
                                    ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                {s.isActive !== false ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Passengers Tab */}
      {subTab === 'passengers' && canViewPassengers && (
        <>
          {passengerSummary && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                  Passengers
                </div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900">
                  {passengerSummary.totalPassengers}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                  Paid Trips
                </div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900">
                  {passengerSummary.totalPaidTrips}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                  Valid Lottery Entries
                </div>
                <div className="mt-1 text-2xl font-extrabold text-amber-600">
                  {passengerSummary.totalValidEntries}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                  Total Fare Spend
                </div>
                <div className="mt-1 text-2xl font-extrabold text-emerald-600">
                  {formatEtb(passengerSummary.totalSpent)} Birr
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search passenger name or phone number..."
              className="w-full bg-transparent text-sm text-slate-800 outline-none"
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3.5">#</th>
                    <th className="px-4 py-3.5">Passenger</th>
                    <th className="px-4 py-3.5">Phone</th>
                    <th className="px-4 py-3.5">Paid Trips</th>
                    <th className="px-4 py-3.5">Lottery Entries</th>
                    <th className="px-4 py-3.5">Total Spent</th>
                    <th className="px-4 py-3.5">Last Ride / Joined</th>
                    <th className="px-4 py-3.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                        Loading passengers...
                      </td>
                    </tr>
                  ) : passengers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                        No registered passengers found
                      </td>
                    </tr>
                  ) : (
                    passengers.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-semibold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                            <span>{p.fullName}</span>
                            {p.winnerEntries > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                <Trophy className="h-3 w-3" />
                                Winner
                              </span>
                            )}
                            {p.refundCount > 0 && (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                {p.refundCount} refund{p.refundCount > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                          {formatDisplayPhone(p.phone)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800">
                            {p.totalTrips}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.paidOrdersCount} settled order{p.paidOrdersCount === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                p.validEntries > 0
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {p.validEntries} valid
                            </span>
                          </div>
                          {(p.totalEntries > p.validEntries || p.invalidatedEntries > 0) && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {p.totalEntries} total
                              {p.invalidatedEntries > 0
                                ? ` · ${p.invalidatedEntries} invalid`
                                : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-emerald-600">
                            {formatEtb(p.totalSpent)} Birr
                          </div>
                          {p.totalTrips > 0 && (
                            <div className="text-[11px] text-slate-500">
                              Avg {formatEtb(p.totalSpent / p.totalTrips)} Birr
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <div>
                            {p.lastRideAt
                              ? formatAddisDate(p.lastRideAt, lang)
                              : 'No paid rides'}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Joined {formatAddisDate(p.createdAt, lang)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => void openPassengerDetail(p.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-500" />
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* User Types & Staff Roles Matrix */}
      {subTab === 'matrix' && canManageStaff && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['Passenger', 'PASSENGER', 'Scans QR code, picks a seat, pays fare, and uses SMS OTP to view trip history & entries.'],
              ['Driver', 'DRIVER', 'Runs trips via the Flutter app, receives fares & voice alerts, and requests withdrawals.'],
              ['Staff', 'STAFF', 'Internal TarifPay team accessing the Staff Portal, governed by DB-checked roles & permissions.'],
            ].map(([title, code, desc]) => (
              <div
                key={code}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{title}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                    {code}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">
              Staff Role Permissions (Enforced Server-Side)
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                [
                  'System Admin',
                  'Tabs: Users & Staff, Audit Logs, Profile & System Settings (Commission & Withdrawal Switch). Sees Finance, Fleet & Campaign short reports on Dashboard.',
                ],
                [
                  'CEO',
                  'Tabs: Executive Dashboard & Profile. Sees Finance, Operations, Campaign & Audit short reports on Dashboard with Campaign & Refund approvals.',
                ],
                [
                  'Operational Officer',
                  'Tabs: Drivers, Campaigns, Passengers & Profile. Submits Refund Requests and tracks status via Dashboard short report.',
                ],
                [
                  'Finance Officer',
                  'Tabs: Transactions, Withdrawals, Refunds & Profile. Sees Fleet, Campaign & Audit short reports on Dashboard.',
                ],
              ].map(([rTitle, rDesc]) => (
                <div
                  key={rTitle}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                >
                  <div className="font-bold text-slate-900">{rTitle}</div>
                  <p className="mt-1 leading-relaxed text-slate-600">{rDesc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Staff Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveStaff}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingStaff ? 'Edit Staff Member' : 'Add Staff Member'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Full Name *
                </label>
                <input
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Staff full name"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Phone Number *
                </label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+251911223344"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@tarifpay.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Staff Role *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as StaffRole)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-900 outline-none focus:border-[#FDB82B]"
                >
                  <option value="OPERATIONS">Operational Officer</option>
                  <option value="FINANCE">Finance Officer</option>
                  <option value="CEO">CEO</option>
                  <option value="SUPER_ADMIN">System Admin</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  {editingStaff ? 'New Password (leave blank to keep current)' : 'Password *'}
                </label>
                <input
                  type="password"
                  required={!editingStaff}
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-[#FDB82B]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#FDB82B] px-4 py-2 text-xs font-extrabold text-[#2B1D00] hover:bg-[#f0aa1e] disabled:opacity-60"
              >
                {busy ? 'Saving...' : editingStaff ? 'Save Changes' : 'Create Staff'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Passenger Details Modal */}
      {detailModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setDetailModalOpen(false)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {passengerDetail?.passenger.fullName ?? 'Passenger Details'}
                </h3>
                {passengerDetail && (
                  <p className="text-xs text-slate-500">
                    <span className="font-mono">
                      {formatDisplayPhone(passengerDetail.passenger.phone)}
                    </span>{' '}
                    · Joined{' '}
                    {formatAddisDate(passengerDetail.passenger.createdAt, lang)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close passenger details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {detailLoading ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Loading passenger activity &amp; entries...
                </div>
              ) : detailError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {detailError}
                </div>
              ) : passengerDetail ? (
                <>
                  {/* Stats strip */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                      <div className="text-[10px] font-bold text-amber-800 uppercase">
                        Valid Entries
                      </div>
                      <div className="mt-1 text-xl font-extrabold text-amber-900">
                        {passengerDetail.passenger.validEntries}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        Total Entries
                      </div>
                      <div className="mt-1 text-xl font-extrabold text-slate-900">
                        {passengerDetail.passenger.totalEntries}
                      </div>
                      {passengerDetail.passenger.invalidatedEntries > 0 && (
                        <div className="text-[10px] text-rose-600 font-semibold">
                          {passengerDetail.passenger.invalidatedEntries} invalidated
                        </div>
                      )}
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        Paid Trips
                      </div>
                      <div className="mt-1 text-xl font-extrabold text-slate-900">
                        {passengerDetail.passenger.totalTrips}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {passengerDetail.passenger.paidOrdersCount} settled orders
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                      <div className="text-[10px] font-bold text-emerald-800 uppercase">
                        Total Spent
                      </div>
                      <div className="mt-1 text-xl font-extrabold text-emerald-700">
                        {formatEtb(passengerDetail.passenger.totalSpent)} Birr
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        Legacy Coins
                      </div>
                      <div className="mt-1 text-xl font-extrabold text-slate-700">
                        {passengerDetail.passenger.coinsBalance}
                      </div>
                      {typeof passengerDetail.passenger.lifetimeCoins === 'number' && (
                        <div className="text-[10px] text-slate-500">
                          {passengerDetail.passenger.lifetimeCoins} lifetime
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Detail sub-tabs */}
                  <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
                    <button
                      type="button"
                      onClick={() => setDetailTab('entries')}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        detailTab === 'entries'
                          ? 'bg-[#0B2239] text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Lottery Entries ({passengerDetail.recentEntries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('orders')}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        detailTab === 'orders'
                          ? 'bg-[#0B2239] text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Rides &amp; Payments ({passengerDetail.recentOrders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('refunds')}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        detailTab === 'refunds'
                          ? 'bg-[#0B2239] text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Refunds ({passengerDetail.refundRequests.length})
                    </button>
                  </div>

                  {detailTab === 'entries' && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-100 bg-slate-50 font-bold text-slate-500 uppercase">
                          <tr>
                            <th className="px-3.5 py-2.5">Entry #</th>
                            <th className="px-3.5 py-2.5">Campaign</th>
                            <th className="px-3.5 py-2.5">Seat / Qty</th>
                            <th className="px-3.5 py-2.5">Payment Ref</th>
                            <th className="px-3.5 py-2.5">Status</th>
                            <th className="px-3.5 py-2.5">Issued</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {passengerDetail.recentEntries.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="px-4 py-8 text-center text-slate-500"
                              >
                                No lottery entries issued for this passenger yet
                              </td>
                            </tr>
                          ) : (
                            passengerDetail.recentEntries.map((entry) => (
                              <tr key={entry.id}>
                                <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">
                                  {entry.publicEntryNumber}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <div className="font-semibold text-slate-800">
                                    {entry.campaignName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {entry.campaignCode}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-700">
                                  {entry.seatNumber ? `Seat #${entry.seatNumber}` : '—'}
                                  <span className="ml-1 text-slate-400">
                                    ({entry.seatsInPurchase} seat{entry.seatsInPurchase > 1 ? 's' : ''})
                                  </span>
                                </td>
                                <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">
                                  {entry.paymentReference ?? '—'}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      entry.status === 'VALID'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : entry.status === 'INVALIDATED'
                                          ? 'bg-rose-100 text-rose-800'
                                          : entry.status === 'SELECTED' ||
                                              entry.status === 'WINNER_CONFIRMED'
                                            ? 'bg-amber-100 text-amber-900'
                                            : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {entry.status}
                                  </span>
                                  {entry.invalidationReason && (
                                    <div className="mt-0.5 text-[10px] text-rose-600">
                                      {entry.invalidationReason}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-500">
                                  {formatAddisDate(entry.issuedAt, lang)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {detailTab === 'orders' && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-100 bg-slate-50 font-bold text-slate-500 uppercase">
                          <tr>
                            <th className="px-3.5 py-2.5">Order Ref</th>
                            <th className="px-3.5 py-2.5">Driver / Route</th>
                            <th className="px-3.5 py-2.5">Seat</th>
                            <th className="px-3.5 py-2.5">Amount</th>
                            <th className="px-3.5 py-2.5">Entries</th>
                            <th className="px-3.5 py-2.5">Status</th>
                            <th className="px-3.5 py-2.5">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {passengerDetail.recentOrders.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="px-4 py-8 text-center text-slate-500"
                              >
                                No payment orders recorded yet
                              </td>
                            </tr>
                          ) : (
                            passengerDetail.recentOrders.map((o) => (
                              <tr key={o.id}>
                                <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-slate-800">
                                  {o.merchOrderId}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <div className="font-semibold text-slate-800">
                                    {o.driverName} ({o.driverCode})
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {o.routeName ?? `${o.carModel} · ${o.plateNumber}`}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-700">
                                  {o.seatNumber ? `#${o.seatNumber}` : '—'}
                                </td>
                                <td className="px-3.5 py-2.5 font-bold text-emerald-600">
                                  {formatEtb(o.amount)} Birr
                                  {o.refundedAmount > 0 && (
                                    <div className="text-[10px] text-rose-600">
                                      -{formatEtb(o.refundedAmount)} refunded
                                    </div>
                                  )}
                                </td>
                                <td className="px-3.5 py-2.5 font-semibold text-amber-700">
                                  {o.entriesCount}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      o.status === 'PAID'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : o.status === 'REFUNDED' ||
                                            o.status === 'PARTIALLY_REFUNDED'
                                          ? 'bg-rose-100 text-rose-800'
                                          : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {o.status}
                                  </span>
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-500">
                                  {formatAddisDate(o.paidAt ?? o.createdAt, lang)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {detailTab === 'refunds' && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-100 bg-slate-50 font-bold text-slate-500 uppercase">
                          <tr>
                            <th className="px-3.5 py-2.5">Order Ref</th>
                            <th className="px-3.5 py-2.5">Amount</th>
                            <th className="px-3.5 py-2.5">Reason</th>
                            <th className="px-3.5 py-2.5">Status</th>
                            <th className="px-3.5 py-2.5">Requested</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {passengerDetail.refundRequests.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-8 text-center text-slate-500"
                              >
                                No refund requests for this passenger
                              </td>
                            </tr>
                          ) : (
                            passengerDetail.refundRequests.map((r) => (
                              <tr key={r.id}>
                                <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-slate-800">
                                  {r.merchOrderId}
                                </td>
                                <td className="px-3.5 py-2.5 font-bold text-rose-600">
                                  {formatEtb(r.grossAmount)} Birr
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-700">
                                  {r.reason}
                                  {r.transferReference && (
                                    <div className="text-[10px] font-mono text-slate-500">
                                      Transfer: {r.transferReference}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                    {r.status}
                                  </span>
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-500">
                                  {formatAddisDate(r.createdAt, lang)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
