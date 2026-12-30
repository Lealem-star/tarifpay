import { ArrowLeft, KeyRound, Languages } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { toast } from '../components/ToastProvider';
import { setPassengerToken, tr } from '../lib/api';
import {
  useRequestPassengerOtpMutation,
  useVerifyPassengerOtpMutation,
} from '../store/api/tarifpayApi';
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
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  const [requestOtpMut, { isLoading: requestingOtp }] =
    useRequestPassengerOtpMutation();
  const [verifyOtpMut, { isLoading: verifyingOtp }] =
    useVerifyPassengerOtpMutation();
  const busy = requestingOtp || verifyingOtp;

  const cleanPhoneDigits = phone.replace(/\D/g, '').replace(/^(251|0)/, '');
  const isPhoneValid = /^[97]\d{8}$/.test(cleanPhoneDigits);
  const isCodeValid = /^\d{6}$/.test(code.trim());

  async function requestOtp() {
    if (!isPhoneValid) {
      toast.warning(
        lang === 'am'
          ? 'ትክክለኛ የስልክ ቁጥር ያስገቡ (09xxxxxxxx ወይም 07xxxxxxxx)።'
          : 'Enter a valid phone number (09xxxxxxxx or 07xxxxxxxx).',
      );
      return;
    }

    try {
      const res = await requestOtpMut({ phone: cleanPhoneDigits }).unwrap();
      setDevOtpHint(res.devOtp ?? null);
      setStep('otp');
      toast.info(
        lang === 'am'
          ? 'ባለ 6 አሃዝ የማረጋገጫ ኮድ ተልኳል።'
          : 'Verification OTP sent to your phone.',
      );
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not send verification code.',
      );
    }
  }

  async function handleRequestOtp(e: FormEvent) {
    e.preventDefault();
    await requestOtp();
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    if (!isCodeValid) {
      toast.warning(
        lang === 'am'
          ? 'ባለ 6 አሃዝ የማረጋገጫ ኮድ ያስገቡ።'
          : 'Enter the 6-digit verification code.',
      );
      return;
    }

    try {
      const res = await verifyOtpMut({
        phone: cleanPhoneDigits,
        code: code.trim(),
      }).unwrap();
      setPassengerToken(res.token);
      toast.success(
        lang === 'am' ? 'በተሳካ ሁኔታ ገብተዋል።' : 'Signed in successfully.',
      );
      onAuthenticated(res.passenger);
    } catch (err) {
      toast.error(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Verification failed.',
      );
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
            {step === 'phone'
              ? lang === 'am'
                ? 'የጉዞ ታሪክዎን እና ዕጣዎችዎን ለማየት ስልክ ቁጥርዎን ያስገቡና በSMS የሚላከውን ኮድ ያረጋግጡ።'
                : 'Enter the phone number you used when paying a fare. We will send a 6-digit OTP to access your trip history and entries.'
              : lang === 'am'
                ? `ወደ +251${cleanPhoneDigits} የተላከውን ባለ 6 አሃዝ ኮድ ያስገቡ።`
                : `Enter the 6-digit verification code sent to +251${cleanPhoneDigits}.`}
          </p>

          {devOtpHint && step === 'otp' && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
              {lang === 'am' ? 'የሙከራ ኮድ (Dev OTP):' : 'Verification OTP:'}{' '}
              <span className="font-mono text-sm font-extrabold">{devOtpHint}</span>
            </div>
          )}

          {step === 'phone' ? (
            <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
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
                  isPhoneValid
                    ? 'bg-[#FDB82B] text-[#2B1D00] shadow-xs hover:bg-[#f0aa1e]'
                    : 'bg-[#CBD2DC] text-slate-800 hover:bg-[#bfc7d3]'
                } disabled:opacity-60`}
              >
                {busy ? tr(lang, 'Sending OTP...') : tr(lang, 'Send OTP')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">
                  {tr(lang, 'Enter 6-digit verification code')}
                </label>
                <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 focus-within:border-[#FDB82B]">
                  <KeyRound className="h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full bg-transparent font-mono text-base font-bold tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className={`mt-2 w-full rounded-xl py-3.5 text-sm font-bold transition ${
                  isCodeValid
                    ? 'bg-[#FDB82B] text-[#2B1D00] shadow-xs hover:bg-[#f0aa1e]'
                    : 'bg-[#CBD2DC] text-slate-800 hover:bg-[#bfc7d3]'
                } disabled:opacity-60`}
              >
                {busy
                  ? tr(lang, 'Verifying...')
                  : tr(lang, 'Verify & Continue')}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs font-semibold">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setStep('phone');
                    setCode('');
                    setDevOtpHint(null);
                  }}
                  className="text-slate-600 hover:text-slate-900 hover:underline"
                >
                  {tr(lang, 'Change phone number')}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void requestOtp()}
                  className="text-[#D99B00] hover:underline"
                >
                  {tr(lang, 'Resend OTP')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
