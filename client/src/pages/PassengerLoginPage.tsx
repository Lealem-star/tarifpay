import { ArrowLeft, Languages, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { apiRequest, setPassengerToken, tr } from '../lib/api';
import type { Lang, PassengerProfile } from '../types';

interface PassengerLoginPageProps {
  lang: Lang;
  pendingDriverCode: string | null;
  onToggleLang: () => void;
  onGoHome: () => void;
  onAuthenticated: (passenger: PassengerProfile) => void;
}

export function PassengerLoginPage({
  lang,
  pendingDriverCode,
  onToggleLang,
  onGoHome,
  onAuthenticated,
}: PassengerLoginPageProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const cleanPhoneDigits = phone.replace(/\D/g, '').replace(/^(251|0)/, '');
  const isFormValid =
    fullName.trim().length >= 2 && /^[97]\d{8}$/.test(cleanPhoneDigits);

  async function handleSendOtp(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!isFormValid) {
      setError('Enter your full name and a valid phone number (09xxxxxxxx or 07xxxxxxxx).');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message: string;
        phone: string;
        devOtp?: string;
      }>('/passenger/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: cleanPhoneDigits,
        }),
      });
      setDevOtp(res.devOtp ?? null);
      setStep('otp');
      setCooldown(45);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanOtp = otp.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Enter the 6-digit verification code.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        passenger: PassengerProfile;
      }>('/passenger/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: cleanPhoneDigits,
          code: cleanOtp,
        }),
      });
      setPassengerToken(res.token);
      onAuthenticated(res.passenger);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-white px-4 py-6">
      <div className="mx-auto flex max-w-md justify-end">
        <button
          type="button"
          onClick={onToggleLang}
          className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-[#FDB82B]"
        >
          <Languages className="h-3.5 w-3.5 text-slate-600" />
          <span>{lang === 'en' ? 'EN' : 'አማ'}</span>
        </button>
      </div>

      <div className="mx-auto mt-10 flex max-w-md flex-col items-center">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D99B00] underline underline-offset-4 transition hover:text-[#b88200]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{tr(lang, 'Go to Home Page')}</span>
        </button>

        {pendingDriverCode && (
          <div className="mt-5 flex w-full items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950">
            <QrCode className="h-4 w-4 shrink-0 text-[#D99B00]" />
            <span>
              Taxi Driver ID <span className="font-bold">{pendingDriverCode}</span>{' '}
              detected — sign in with your phone to pick your seat & pay.
            </span>
          </div>
        )}

        <div className="mt-6 w-full rounded-2xl bg-[#FBF2E9] p-6 shadow-xs sm:p-8">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {tr(lang, 'Log In')}
          </h1>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {step === 'phone' ? (
            <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">
                  {tr(lang, 'Full Name')}
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={tr(lang, 'Full Name')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#FDB82B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">
                  {tr(lang, 'Phone Number')}
                </label>
                <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 focus-within:border-[#FDB82B]">
                  <span className="text-sm font-semibold text-slate-800">
                    +251
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09xxxxxxxx"
                    className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className={`mt-2 w-full rounded-xl py-3.5 text-sm font-bold transition ${
                  isFormValid
                    ? 'bg-[#FDB82B] text-[#2B1D00] shadow-xs hover:bg-[#f0aa1e]'
                    : 'bg-[#CBD2DC] text-slate-800 hover:bg-[#bfc7d3]'
                } disabled:opacity-60`}
              >
                {busy ? tr(lang, 'Sending OTP...') : tr(lang, 'Send OTP')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-white p-3.5 text-xs text-slate-700">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <div className="font-bold text-slate-900">
                    {tr(lang, 'Enter 6-digit verification code')}
                  </div>
                  <div className="mt-0.5 text-slate-500">
                    Sent via SMS to +251{cleanPhoneDigits}
                  </div>
                </div>
              </div>

              {devOtp && (
                <button
                  type="button"
                  onClick={() => setOtp(devOtp)}
                  className="w-full rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100"
                >
                  Dev OTP: {devOtp} (Tap to fill)
                </button>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">
                  6-Digit Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.35em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-300 focus:border-[#FDB82B] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#FDB82B] py-3.5 text-sm font-extrabold text-[#2B1D00] shadow-xs transition hover:bg-[#f0aa1e] disabled:opacity-60"
              >
                {busy ? tr(lang, 'Verifying...') : tr(lang, 'Verify & Continue')}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs font-semibold">
                <button
                  type="button"
                  disabled={cooldown > 0 || busy}
                  onClick={() => void handleSendOtp()}
                  className="inline-flex items-center gap-1 text-amber-800 hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  {cooldown > 0
                    ? `${tr(lang, 'Resend OTP')} (${cooldown}s)`
                    : tr(lang, 'Resend OTP')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setOtp('');
                    setError(null);
                  }}
                  className="text-slate-600 hover:text-slate-900 hover:underline"
                >
                  {tr(lang, 'Change phone number')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
