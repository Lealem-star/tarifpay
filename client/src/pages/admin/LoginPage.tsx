import { ArrowLeft, Lock, Phone } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { adminApiRequest, LOGO_SRC, setAdminToken } from '../../lib/api';
import type { AdminUser } from '../../types';

interface LoginPageProps {
  onLogin: (admin: AdminUser) => void;
  onGoHome: () => void;
}

export function LoginPage({ onLogin, onGoHome }: LoginPageProps) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await adminApiRequest<{ token: string; admin: AdminUser }>(
        '/admin/login',
        {
          method: 'POST',
          body: JSON.stringify({ phone, password }),
        },
      );
      setAdminToken(res.token);
      onLogin(res.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 p-4">
      <button
        type="button"
        onClick={onGoHome}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home Page
      </button>

      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="flex flex-col items-center text-center">
          <img
            src={LOGO_SRC}
            alt="TarifPay"
            className="h-20 w-auto object-contain"
          />
          <span className="mt-3 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold tracking-wide text-amber-900 uppercase">
            Staff Portal
          </span>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Sign in to TarifPay
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in with your TarifPay staff phone number and password
          </p>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold tracking-wide text-slate-600 uppercase">
              Phone Number
            </label>
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-[#FDB82B] focus-within:bg-white">
              <Phone className="h-4.5 w-4.5 text-slate-400" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0911 223 344 or +251 911 223 344"
                className="w-full bg-transparent text-sm text-slate-900 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold tracking-wide text-slate-600 uppercase">
              Password
            </label>
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-[#FDB82B] focus-within:bg-white">
              <Lock className="h-4.5 w-4.5 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent text-sm text-slate-900 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#FDB82B] py-3 text-sm font-bold text-[#2B1D00] shadow-sm transition hover:bg-[#f0aa1e] disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
