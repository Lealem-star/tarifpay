import { ArrowLeft, Languages } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { apiRequest, setPassengerToken, tr } from '../lib/api';
import type { Lang, PassengerProfile } from '../types';

interface PassengerLoginPageProps {
  lang: Lang;
  onToggleLang: () => void;
  onGoHome: () => void;
  onAuthenticated: (passenger: PassengerProfile) => void;
}

export function PassengerLoginPage({
  lang,
  onToggleLang,
  onGoHome,
  onAuthenticated,
}: PassengerLoginPageProps) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanPhoneDigits = phone.replace(/\D/g, '').replace(/^(251|0)/, '');
  const isFormValid = /^[97]\d{8}$/.test(cleanPhoneDigits);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isFormValid) {
      setError(
        lang === 'am'
          ? 'ትክክለኛ የስልክ ቁጥር ያስገቡ (09xxxxxxxx ወይም 07xxxxxxxx)።'
          : 'Enter a valid phone number (09xxxxxxxx or 07xxxxxxxx).',
      );
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        passenger: PassengerProfile;
      }>('/passenger/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone: cleanPhoneDigits,
        }),
      });
      setPassengerToken(res.token);
      onAuthenticated(res.passenger);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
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

        <div className="mt-6 w-full rounded-2xl bg-[#FBF2E9] p-6 shadow-xs sm:p-8">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {tr(lang, 'Log In')}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {lang === 'am'
              ? 'ቀደም ሲል ክፍያ የፈጸሙበትን ስልክ ቁጥር ያስገቡ። አዲስ ከሆኑ ታክሲ ሲከፍሉ በቀጥታ ይመዘገባሉ።'
              : 'Sign in with the phone number you used when paying a fare. New riders register automatically on first payment.'}
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
              {busy
                ? lang === 'am'
                  ? 'በመግባት ላይ...'
                  : 'Signing in...'
                : tr(lang, 'Log In')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
