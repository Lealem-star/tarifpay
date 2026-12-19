import { Lock, Mail, Server } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  apiRequest,
  DEFAULT_LOCAL_API,
  DEFAULT_RENDER_API,
  getApiBaseUrl,
  setAdminToken,
  setApiBaseUrl,
} from '../lib/api';
import type { AdminUser } from '../types';

interface LoginPageProps {
  onLogin: (admin: AdminUser) => void;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [email, setEmail] = useState('admin@tarifpay.com');
  const [password, setPassword] = useState('');
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl);
  const [showApiBox, setShowApiBox] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      setApiBaseUrl(apiUrl);
      const res = await apiRequest<{ token: string; admin: AdminUser }>(
        '/admin/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="flex flex-col items-center text-center">
          <img
            src="/tarifpay_logo.png"
            alt="TarifPay"
            className="h-20 w-auto object-contain"
          />
          <span className="mt-3 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold tracking-wide text-amber-900 uppercase">
            Admin Console
          </span>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Sign in to TarifPay
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage drivers, trips, routes, and payouts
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
              Admin Email
            </label>
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-[#FDB82B] focus-within:bg-white">
              <Mail className="h-4.5 w-4.5 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@tarifpay.com"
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

        <div className="mt-5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setShowApiBox((v) => !v)}
            className="flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <Server className="h-3.5 w-3.5" />
            Server: {apiUrl.replace(/^https?:\/\//, '')}
          </button>

          {showApiBox && (
            <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
              <input
                type="url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setApiUrl(DEFAULT_RENDER_API)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Render Live
                </button>
                <button
                  type="button"
                  onClick={() => setApiUrl(DEFAULT_LOCAL_API)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Local :4000
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
