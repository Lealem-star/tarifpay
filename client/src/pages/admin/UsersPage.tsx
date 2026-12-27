import {
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { adminApiRequest, formatAddisDate, formatEtb } from '../../lib/api';
import type {
  AdminPassengerItem,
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
  const [totalCount, setTotalCount] = useState(0);
  const [staffList, setStaffList] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      passengers: AdminPassengerItem[];
    }>(`/admin/passengers?${qs.toString()}`);
    setPassengers(res.passengers);
    setTotalCount(res.totalCount);
  }, [canViewPassengers, search]);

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
                    <th className="px-4 py-3.5">Total Spent</th>
                    <th className="px-4 py-3.5">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                        Loading passengers...
                      </td>
                    </tr>
                  ) : passengers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                        No registered passengers found
                      </td>
                    </tr>
                  ) : (
                    passengers.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-semibold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-900">
                          {p.fullName}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                          {formatDisplayPhone(p.phone)}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-700">
                          {p.totalTrips}
                        </td>
                        <td className="px-4 py-3.5 font-bold text-emerald-600">
                          {formatEtb(p.totalSpent)} Birr
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {formatAddisDate(p.createdAt, lang)}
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
    </div>
  );
}
