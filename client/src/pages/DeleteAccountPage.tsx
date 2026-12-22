import { ArrowLeft, CheckCircle2, Languages } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { Lang } from '../types';

interface DeleteAccountPageProps {
  lang: Lang;
  onToggleLang: () => void;
  onGoHome: () => void;
  onOpenPrivacy: () => void;
}

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="border-l-[3px] border-[#FDB82B] pl-3 text-xs font-extrabold tracking-wider text-slate-900 uppercase">
      {children}
    </h2>
  );
}

export function DeleteAccountPage({
  lang,
  onToggleLang,
  onGoHome,
  onOpenPrivacy,
}: DeleteAccountPageProps) {
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const isAm = lang === 'am';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmittedMsg(null);

    const digits = phone.replace(/\D/g, '').replace(/^(251|0)/, '');
    if (!/^[97]\d{8}$/.test(digits)) {
      setError(
        isAm
          ? 'ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (09xxxxxxxx ወይም 07xxxxxxxx)።'
          : 'Enter a valid registered phone number (09xxxxxxxx or 07xxxxxxxx).',
      );
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/passenger/delete-account-request',
        {
          method: 'POST',
          body: JSON.stringify({
            phone: digits,
            reason: reason.trim() || undefined,
          }),
        },
      );
      setSubmittedMsg(
        isAm
          ? 'የመለያ መሰረዝ ጥያቄዎ ተመዝግቧል። መገለጫዎ በ30 የስራ ቀናት ውስጥ ይሰረዛል ወይም ማንነቱ ይደበቃል።'
          : res.message,
      );
      setPhone('');
      setReason('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not submit deletion request. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFFEFC] text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-amber-100/80 bg-[#FDF8F3]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src="./tarifpay_logo.png"
              alt="TarifPay"
              className="h-9 w-auto rounded-lg bg-white p-1 shadow-2xs object-contain"
            />
            <span className="font-display text-base font-bold text-slate-900">
              TarifPay
            </span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleLang}
              className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-[#FDB82B]"
            >
              <Languages className="h-3.5 w-3.5 text-slate-600" />
              <span>{lang === 'en' ? 'EN' : 'አማ'}</span>
            </button>

            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isAm ? 'ወደ መነሻ' : 'Back to home'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          {isAm ? 'የTarifPay መለያዎን ይሰርዙ' : 'Delete your TarifPay account'}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
          {isAm
            ? 'በTarifPay Driver እና TarifPay Passenger መተግበሪያዎች ውስጥ መለያዎን እንዴት መሰረዝ እንደሚችሉ እና ውሂብዎ ምን እንደሚሆን።'
            : 'How to delete your account in the TarifPay Driver and TarifPay Passenger apps, and what happens to your data when you do.'}
        </p>

        {/* REQUEST IT IN THE APP */}
        <section className="mt-9 space-y-4">
          <SectionHeading>
            {isAm ? 'በመተግበሪያው ውስጥ ይጠይቁ' : 'REQUEST IT IN THE APP'}
          </SectionHeading>

          <div className="space-y-1.5 text-sm text-slate-600">
            <div className="font-bold text-slate-900">
              {isAm ? 'አሽከርካሪዎች' : 'Drivers'}
            </div>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                {isAm
                  ? 'የTarifPay Driver መተግበሪያን ይክፈቱና ይግቡ።'
                  : 'Open the TarifPay Driver app and sign in.'}
              </li>
              <li>{isAm ? 'ወደ Profile ይሂዱ።' : 'Go to Profile.'}</li>
              <li>
                {isAm
                  ? 'Delete Account የሚለውን ይንኩ እና በPIN ያረጋግጡ።'
                  : 'Tap Delete Account and confirm with your PIN.'}
              </li>
            </ol>
          </div>

          <div className="space-y-1 text-sm text-slate-600">
            <div className="font-bold text-slate-900">
              {isAm ? 'ተሳፋሪዎች' : 'Passengers'}
            </div>
            <p>
              {isAm
                ? 'ከታች ያለውን ቅጽ የተመዘገቡበትን ስልክ ቁጥር በመጠቀም ይሙሉ።'
                : 'Use the form below with the number you signed up with.'}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200/80 bg-[#FFFDF0] px-4 py-3 text-xs font-medium text-amber-950 sm:text-sm">
            {isAm
              ? 'አሽከርካሪዎች፡ መለያዎን ከመሰረዝዎ በፊት በዋሌትዎ ውስጥ የቀረውን ቀሪ ሂሳብ ያውጡ።'
              : 'Drivers: withdraw any balance left in your wallet before you ask for deletion.'}
          </div>
        </section>

        {/* OR REQUEST IT HERE */}
        <section className="mt-10 space-y-4">
          <SectionHeading>
            {isAm ? 'ወይም እዚህ ይጠይቁ' : 'OR REQUEST IT HERE'}
          </SectionHeading>
          <p className="text-sm text-slate-600">
            {isAm
              ? 'መለያዎ የተመዘገበበትን ስልክ ቁጥር ያስገቡ። መግባት አያስፈልግዎትም።'
              : "Enter the phone number your account is registered with. You don't need to sign in."}
          </p>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            {submittedMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{submittedMsg}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                {isAm ? 'ስልክ ቁጥር' : 'Phone number'}
              </label>
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09XXXXXXXX"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#FDB82B] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                {isAm ? 'ምክንያት (አማራጭ)' : 'Reason (optional)'}
              </label>
              <textarea
                rows={4}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  isAm
                    ? 'ከፈለጉ ለምን እንደሚወጡ ይንገሩን'
                    : "Tell us why you're leaving, if you like"
                }
                className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#FDB82B] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#FDB82B] px-5 py-2.5 text-sm font-bold text-[#2B1D00] shadow-2xs transition hover:bg-[#f0aa1e] disabled:opacity-60"
            >
              {busy
                ? isAm
                  ? 'በመላክ ላይ...'
                  : 'Submitting...'
                : isAm
                  ? 'መሰረዝ ይጠይቁ'
                  : 'Request deletion'}
            </button>
          </form>
        </section>

        {/* WHAT WE DELETE */}
        <section className="mt-10 space-y-3">
          <SectionHeading>
            {isAm ? 'የምንሰርዘው ውሂብ' : 'WHAT WE DELETE'}
          </SectionHeading>
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">
            <li>
              {isAm
                ? 'መገለጫዎ፡ ሙሉ ስም፣ ስልክ ቁጥር እና የአሽከርካሪ PIN'
                : 'Your profile: full name, phone number, and driver PIN hash'}
            </li>
            <li>
              {isAm
                ? 'የተሽከርካሪና የመስመር ዝርዝሮች፡ የመኪና ሞዴል፣ ሰሌዳ ቁጥር እና የተቀመጡ መስመሮች'
                : 'Vehicle and route details: car model, plate number, and saved routes/stops'}
            </li>
            <li>
              {isAm
                ? 'የተሳፋሪ ኮይንና የመተግበሪያ ምርጫዎች፡ የTarifPay Coin ቀሪ እና የቋንቋ/ድምፅ ቅንብሮች'
                : 'Loyalty & preferences: TarifPay Coin balance, voice/theme settings, and active session tokens'}
            </li>
            <li>
              {isAm
                ? 'የAddisPay ክፍያ ማጣቀሻ እና ጊዜያዊ የOTP ማረጋገጫ መዝገቦች'
                : 'Linked payment references and temporary OTP verification records'}
            </li>
          </ul>
        </section>

        {/* WHAT WE KEEP, AND FOR HOW LONG */}
        <section className="mt-10 space-y-3">
          <SectionHeading>
            {isAm
              ? 'የምናቆየው እና ለምን ያህል ጊዜ'
              : 'WHAT WE KEEP, AND FOR HOW LONG'}
          </SectionHeading>
          <ul className="list-disc space-y-2.5 pl-5 text-sm text-slate-600">
            <li>
              <strong className="font-semibold text-slate-900">
                {isAm
                  ? 'የክፍያ እና የግብይት መዝገቦች፡'
                  : 'Payment and transaction records:'}
              </strong>{' '}
              {isAm
                ? 'የተከፈሉ ታሪፎች፣ ዋሌት እና የማውጣት ታሪክ የኢትዮጵያ የፋይናንስና የመዝገብ አያያዝ ህግ በሚጠይቀው መሰረት ይቀመጣሉ።'
                : 'Fares paid, wallet, and withdrawal history are kept for as long as Ethiopian financial and records-keeping law requires.'}
            </li>
            <li>
              <strong className="font-semibold text-slate-900">
                {isAm
                  ? 'የጉዞ እና የክፍያ ትዕዛዝ መዝገቦች፡'
                  : 'Trip and payment-order records:'}
              </strong>{' '}
              {isAm
                ? 'አለመግባባቶችን ለመፍታትና ማጭበርበርን ለመከላከል ለተወሰነ ጊዜ በተጠበቀ ማከማቻ ይቀመጣሉ፣ ከዚያም ማንነታቸው ይደበቃል።'
                : 'Kept in a secure store for a reasonable period to resolve disputes and prevent abuse, then anonymized.'}
            </li>
          </ul>
        </section>

        {/* HOW LONG IT TAKES */}
        <section className="mt-10 space-y-3">
          <SectionHeading>
            {isAm ? 'ምን ያህል ጊዜ ይወስዳል' : 'HOW LONG IT TAKES'}
          </SectionHeading>
          <p className="text-sm text-slate-600">
            {isAm
              ? 'መገለጫዎ ጥያቄዎ በቀረበ በ30 የስራ ቀናት ውስጥ ይሰረዛል ወይም ማንነቱ ይደበቃል። የተሰረዘ መለያ መልሶ ማግኘት አይቻልም።'
              : 'Your profile is deleted or anonymized within 30 business days of your request. A deleted account cannot be restored.'}
          </p>
        </section>

        {/* Links & Back */}
        <div className="mt-8 space-y-6">
          <div>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="text-sm font-bold text-slate-900 underline decoration-[#FDB82B] decoration-2 underline-offset-4 transition hover:text-amber-800"
            >
              {isAm ? 'ሙሉውን የግላዊነት ፖሊሲ ያንብቡ' : 'Read the full Privacy Policy'}
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isAm ? 'ወደ መነሻ' : 'Back to home'}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
