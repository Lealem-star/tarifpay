import {
  Camera,
  CheckCircle2,
  KeyRound,
  Languages,
  Monitor,
  Moon,
  Palette,
  Save,
  Sun,
  Trash2,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { toast } from '../../components/ToastProvider';
import { setAdminToken } from '../../lib/api';
import {
  useUpdateAdminPasswordMutation,
  useUpdateAdminProfileMutation,
} from '../../store/api/tarifpayApi';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { setLang } from '../../store/slices/uiSlice';
import type { AdminUser, Lang, PortalTheme } from '../../types';

interface ProfilePageProps {
  admin: AdminUser;
  onAdminUpdated: (admin: AdminUser) => void;
  portalTheme?: PortalTheme;
  onChangePortalTheme?: (next: PortalTheme) => void;
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxSize = 240;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        if (compressed.length > 58000) {
          resolve(canvas.toDataURL('image/jpeg', 0.65));
        } else {
          resolve(compressed);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePage({
  admin,
  onAdminUpdated,
  portalTheme = 'light',
  onChangePortalTheme,
}: ProfilePageProps) {
  const dispatch = useAppDispatch();
  const lang = useAppSelector((s) => s.ui.lang);

  const [fullName, setFullName] = useState(
    admin.fullName ?? 'TarifPay Staff Member',
  );
  const [email, setEmail] = useState(admin.email ?? '');
  const [phone, setPhone] = useState(admin.phone ?? '');
  const [profilePicture, setProfilePicture] = useState<string | null>(
    admin.profilePicture ?? null,
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [updateProfileMut, { isLoading: savingProfile }] =
    useUpdateAdminProfileMutation();
  const [updatePasswordMut, { isLoading: savingPassword }] =
    useUpdateAdminPasswordMutation();

  useEffect(() => {
    setFullName(admin.fullName ?? 'TarifPay Staff Member');
    setEmail(admin.email ?? '');
    setPhone(admin.phone ?? '');
    setProfilePicture(admin.profilePicture ?? null);
  }, [admin]);

  async function handlePhotoSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setProfilePicture(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to process image');
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await updateProfileMut({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase() || null,
        profilePicture: profilePicture?.trim() || null,
      }).unwrap();
      setAdminToken(res.token);
      onAdminUpdated(res.admin);
      toast.success('Profile details updated.');
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to update profile',
      );
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.warning('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.warning('New password and confirmation do not match.');
      return;
    }
    try {
      const res = await updatePasswordMut({
        currentPassword,
        newPassword,
        confirmPassword,
      }).unwrap();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success(res.message || 'Password updated.');
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to update password',
      );
    }
  }

  const displayName = admin.fullName?.trim() || 'TarifPay Staff Member';
  const fallbackIdent = (admin.phone || admin.email || 'ST').slice(0, 2).toUpperCase();
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || fallbackIdent;

  const staffRole = admin.adminRole ?? 'SUPER_ADMIN';
  const roleLabel =
    staffRole === 'SUPER_ADMIN'
      ? 'System Admin'
      : staffRole === 'CEO'
        ? 'CEO'
        : staffRole === 'OPERATIONS'
          ? 'Operational Officer'
          : 'Finance Officer';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profile</h1>
        <p className="text-sm text-slate-500">
          Manage your staff identity, contact details, profile photo, and password
        </p>
      </div>

      <div className="max-w-3xl space-y-5">
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h3 className="text-base font-bold text-slate-900">
            Staff Profile Details
          </h3>

          <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0B2239] text-base font-extrabold text-[#FDB82B]">
              {profilePicture ? (
                <img
                  src={profilePicture}
                  alt={fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Profile Picture (Optional)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  <Camera className="h-3.5 w-3.5 text-amber-600" />
                  <span>Upload Photo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoSelected}
                    className="hidden"
                  />
                </label>

                {profilePicture && (
                  <button
                    type="button"
                    onClick={() => setProfilePicture(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Staff full name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+251 9XX XXX XXX"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@tarifpay.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Staff Role
              </label>
              <input
                type="text"
                readOnly
                value={roleLabel}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FDB82B] px-4 py-2 text-xs font-extrabold text-[#2B1D00] shadow-xs transition hover:bg-[#f0aa1e] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <KeyRound className="h-4 w-4 text-amber-600" />
            <span>Change Password</span>
          </h3>

          <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Current Password *
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                New Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Confirm Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FDB82B]"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B2239] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
            </button>
          </div>
        </form>

        {/* Appearance / Theme (Staff Portal Only — Public Landing stays unchanged) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Palette className="h-4 w-4 text-amber-600" />
              <span>Appearance / Theme</span>
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 uppercase">
              {portalTheme}
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {(
              [
                {
                  id: 'light',
                  label: 'Light',
                  desc: 'Bright clean workspace',
                  icon: Sun,
                  swatch: 'bg-white border-slate-200',
                  accent: 'bg-amber-400',
                },
                {
                  id: 'dark',
                  label: 'Dark',
                  desc: 'Low-light navy & slate',
                  icon: Moon,
                  swatch: 'bg-[#0b1526] border-[#243654]',
                  accent: 'bg-[#FDB82B]',
                },
                {
                  id: 'system',
                  label: 'System',
                  desc: 'Follow device setting',
                  icon: Monitor,
                  swatch:
                    'bg-gradient-to-r from-white from-50% to-[#0b1526] to-50% border-slate-300',
                  accent: 'bg-sky-500',
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = portalTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangePortalTheme?.(opt.id);
                    toast.info(`Staff Portal theme set to ${opt.label}.`);
                  }}
                  aria-pressed={selected}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-[#FDB82B] bg-amber-50/70 ring-2 ring-[#FDB82B]/40'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`mb-2.5 flex h-10 w-full items-center justify-between rounded-lg border px-2.5 ${opt.swatch}`}
                  >
                    <span className={`h-2.5 w-8 rounded-full ${opt.accent}`} />
                    <span className="h-2 w-2 rounded-full bg-slate-400/60" />
                  </div>
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                      <Icon className="h-3.5 w-3.5 text-amber-600" />
                      {opt.label}
                    </span>
                    {selected && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600" />
                    )}
                  </div>
                  <span className="mt-0.5 text-[11px] text-slate-500">
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Language Preference (All Staff Roles) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Languages className="h-4 w-4 text-amber-600" />
              <span>Language Preference</span>
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 uppercase">
              {lang === 'am' ? 'AM · አማርኛ' : 'EN · English'}
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  id: 'en',
                  code: 'EN',
                  label: 'English',
                  desc: 'English portal interface & labels',
                },
                {
                  id: 'am',
                  code: 'አማ',
                  label: 'አማርኛ (Amharic)',
                  desc: 'የአማርኛ ቋንቋ እና የኢትዮጵያ ቀን አቆጣጠር',
                },
              ] as const
            ).map((opt) => {
              const selected = lang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    dispatch(setLang(opt.id as Lang));
                    toast.info(
                      opt.id === 'am'
                        ? 'ቋንቋ ወደ አማርኛ ተቀይሯል።'
                        : 'Portal language set to English.',
                    );
                  }}
                  aria-pressed={selected}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-[#FDB82B] bg-amber-50/70 ring-2 ring-[#FDB82B]/40'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B2239] text-xs font-extrabold text-[#FDB82B]">
                      {opt.code}
                    </span>
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {opt.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {opt.desc}
                      </div>
                    </div>
                  </div>
                  {selected && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
