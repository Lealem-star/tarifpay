import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Coins,
  Compass,
  Download,
  Languages,
  MapPin,
  Menu,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  Waves,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { tr } from '../lib/api';
import type { Lang } from '../types';

interface LandingPageProps {
  lang: Lang;
  onToggleLang: () => void;
  onOpenApp: () => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onOpenDeleteAccount: () => void;
}

const NAV_LINKS: Array<{ id: string; label: string }> = [
  { id: 'why-tarifpay', label: 'Features' },
  { id: 'how-rides-work', label: 'How it works' },
  { id: 'drivers-riders', label: 'Drivers & passengers' },
  { id: 'bahir-dar-to-ethiopia', label: 'Rollout plan' },
  { id: 'partners', label: 'Partners' },
  { id: 'download', label: 'Download' },
];

export function LandingPage({
  lang,
  onToggleLang,
  onOpenApp,
  onOpenTerms,
  onOpenPrivacy,
  onOpenDeleteAccount,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAm = lang === 'am';

  function scrollToSection(id: string) {
    setMobileMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-[#FFFDF8] text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-amber-100/80 bg-[#FFFDF8]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src="./tarifpay_logo.png"
              alt="TarifPay"
              className="h-10 w-auto object-contain"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900">
              TarifPay
            </span>
          </button>

          <nav className="hidden items-center gap-6 lg:flex">
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
              >
                {tr(lang, item.label)}
              </button>
            ))}
          </nav>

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
              onClick={onOpenApp}
              className="rounded-xl bg-[#FDB82B] px-4 py-2 text-sm font-bold text-[#2B1D00] shadow-xs transition hover:bg-[#f0aa1e]"
            >
              {tr(lang, 'Open app')}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 lg:hidden"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-amber-100 bg-white px-4 py-3 lg:hidden">
            <div className="grid grid-cols-2 gap-2">
              {NAV_LINKS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-amber-50"
                >
                  {tr(lang, item.label)}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section — Lake Tana Breeze & Bahir Dar Palm Gold */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#F0F9FF] via-[#FFF9EC] to-[#FCE4BE] pt-12 pb-20 sm:pt-16 lg:pt-20 lg:pb-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/90 px-4 py-1.5 text-xs font-bold text-sky-900 shadow-2xs">
              <Waves className="h-3.5 w-3.5 text-sky-600" />
              <span>
                {isAm
                  ? 'ከጣና ዳር የተነሳ · በባህር ዳር የተገነባ'
                  : 'Born on the shores of Lake Tana · Built in Bahir Dar'}
              </span>
            </div>

            <h1 className="mt-6 font-display text-4xl leading-[1.08] font-extrabold tracking-tight text-[#0F172A] sm:text-6xl">
              {isAm ? (
                <>
                  ከጣና ዳር እስከ
                  <br />
                  <span className="text-[#E59A00]">እያንዳንዱ ጉዞ።</span>
                </>
              ) : (
                <>
                  From Tana shores to{' '}
                  <span className="text-[#E59A00]">
                    every palm-lined street.
                  </span>
                </>
              )}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {isAm
                ? 'TarifPay በባህር ዳር ባጃጅ፣ ታክሲ እና ሚኒባስ ላይ የQR መቀመጫ ምርጫና በAddisPay ፈጣን ክፍያን ያቀርባል—ዝርዝር ሳንቲም ሳያስጨንቅ ወደ ሌሎች የኢትዮጵያ ከተሞች የሚሰፋ።'
                : 'TarifPay brings seat-back QR fare payments to Bahir Dar’s bajaj, meter taxis, and city minibuses—inspired by the calm flow of Lake Tana and powered by AddisPay as we expand across Ethiopia.'}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onOpenApp}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#FDB82B] px-7 py-3.5 text-sm font-extrabold text-[#2B1D00] shadow-sm transition hover:bg-[#f0aa1e]"
              >
                <span>{isAm ? 'ጉዞ ይቀላቀሉ' : 'Join a Ride'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('how-rides-work')}
                className="rounded-2xl border border-slate-200 bg-white px-7 py-3.5 text-sm font-bold text-slate-800 shadow-2xs transition hover:bg-slate-50"
              >
                {isAm ? 'እንዴት እንደሚሰራ ይመልከቱ' : 'See how rides work'}
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 shadow-2xs">
                <MapPin className="h-3.5 w-3.5 text-[#E59A00]" />
                {isAm ? 'የባህር ዳር ዋና መነሻ' : 'Bahir Dar Home Base'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 shadow-2xs">
                <QrCode className="h-3.5 w-3.5 text-sky-600" />
                {isAm ? 'የወንበር ጀርባ QR + AddisPay' : 'Seat-Back QR + AddisPay'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 shadow-2xs">
                <Bell className="h-3.5 w-3.5 text-rose-500" />
                {isAm ? 'የ“ጫፍ ወራጅ አለ” ድምፅ ማንቂያ' : '“ጫፍ ወራጅ አለ” Voice Alert'}
              </span>
            </div>
          </div>

          {/* Right Phone Preview Mockup — Authentic Bahir Dar Bajaj / Minibus Ride */}
          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <div className="relative w-[300px] rounded-[42px] border-[9px] border-[#0F172A] bg-[#F5F8FB] p-3 shadow-2xl sm:w-[320px]">
              <div className="mx-auto mb-3 h-5 w-24 rounded-full bg-[#0F172A]" />

              <div className="flex items-center justify-between px-1 pb-2.5">
                <span className="text-xs font-extrabold text-slate-900">
                  ◀ {tr(lang, 'Join a Taxi')}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-lg border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-800">
                    文A {lang === 'en' ? 'EN' : 'አማ'}
                  </span>
                  <span className="rounded-lg border border-amber-300 bg-white p-1 text-slate-800">
                    <Menu className="h-3 w-3" />
                  </span>
                </div>
              </div>

              {/* Driver Profile Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400">
                      Driver Profile · Bahir Dar
                    </div>
                    <div className="text-xs font-extrabold text-slate-900">
                      ABEBE T. (Bajaj · TP-380058)
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#FDB82B] p-1.5 text-[#2B1D00]">
                    <QrCode className="h-3.5 w-3.5" />
                  </div>
                </div>

                <div className="mt-2 flex items-end justify-between border-t border-slate-100 pt-2">
                  <div>
                    <div className="text-[10px] text-slate-400">
                      Lakefront Route
                    </div>
                    <div className="text-xs font-bold text-slate-800">
                      ጣና ዳር → ፒያሳ
                    </div>
                    <div className="text-[9px] text-emerald-600 font-semibold">
                      Live Trip · Active
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">Trip Fare</div>
                    <div className="text-xs font-extrabold text-amber-700">
                      25 ETB
                    </div>
                  </div>
                </div>
              </div>

              {/* Bajaj 3-Seat Map Preview (Iconic Bahir Dar transport) */}
              <div className="mt-3 rounded-t-[76px] rounded-b-[24px] border-[2.5px] border-slate-800 bg-[#1D4ED8] px-3 pt-4 pb-3">
                <div className="rounded-t-[56px] rounded-b-2xl border-2 border-slate-800 bg-[#CBD5E1] p-3">
                  <div className="mb-3 flex flex-col items-center">
                    <div className="mb-1.5 h-1.5 w-12 rounded-full bg-slate-800" />
                    <div className="h-9 w-11 rounded-lg border-2 border-slate-800 bg-[#3D6AA5]" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <PreviewSeat num={1} color="bg-[#22B455]" />
                    <PreviewSeat num={2} color="bg-[#3D6AA5]" selected />
                    <PreviewSeat num={3} color="bg-[#C2957B]" />
                  </div>
                </div>
              </div>

              {/* Next-stop + AddisPay CTA Preview */}
              <div className="mt-2.5 space-y-1.5">
                <div className="flex items-center justify-between rounded-xl bg-[#E52D27] px-3 py-2 text-[10px] font-bold text-white">
                  <span>ጫፍ ወራጅ አለ</span>
                  <Bell className="h-3.5 w-3.5" />
                </div>
                <div className="rounded-xl bg-[#22B455] py-2 text-center text-[11px] font-extrabold text-white">
                  Pay 25 ETB with AddisPay
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why TarifPay — Crafted for Bahir Dar */}
      <section
        id="why-tarifpay"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="max-w-2xl">
          <span className="text-xs font-extrabold tracking-widest text-sky-700 uppercase">
            {tr(lang, 'Why TarifPay')}
          </span>
          <h2 className="mt-2 font-display text-3xl font-bold text-slate-900">
            {isAm
              ? 'ለባህር ዳር ጎዳናዎች የተገነባ ዘመናዊ ክፍያ'
              : 'Crafted for Bahir Dar’s palm-lined streets'}
          </h2>
          <p className="mt-2 text-slate-600">
            {isAm
              ? 'ከጣና ሆቴል እስከ ፖሊ ካምፓስ፣ ከመናኸሪያ እስከ አባይ ማዶ—በየዕለቱ የሚጓዙ ተሳፋሪዎችና አሽከርካሪዎች ያለ ዝርዝር ችግር እንዲገናኙ ተዘጋጅቷል።'
              : 'From Tana shore rides to Poly Campus, Menaheria, and Abay Mado—built for the vehicles and corridors Bahir Dar moves on every day.'}
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: QrCode,
              title: 'Seat-Back QR Code',
              desc: 'Every registered driver downloads a custom QR sticker and places it behind the seat—scan once and your ride opens immediately.',
            },
            {
              icon: Smartphone,
              title: 'Bajaj, Taxi & Minibus Layouts',
              desc: 'See exact seat maps tailored for Bahir Dar’s 3-seat bajaj, 5-seat taxis, 12-seat dolphins, and buses.',
            },
            {
              icon: Wallet,
              title: 'AddisPay Checkout by Phone',
              desc: 'Pick your seat first, enter your +251 phone number at checkout, and pay seamlessly through AddisPay Merchant Gateway.',
            },
            {
              icon: Bell,
              title: 'ጫፍ ወራጅ አለ Voice Alert',
              desc: 'Tap once to trigger an instant spoken Amharic drop-off alert on the driver’s phone—calm and clear even in busy traffic.',
            },
            {
              icon: Coins,
              title: 'TarifPay Coin Perks',
              desc: 'Collect +10 TarifPay coins on every verified fare payment and track your rides along the lake and city avenues.',
            },
            {
              icon: ShieldCheck,
              title: 'Clear Mid-Route Fares',
              desc: 'Drivers configure main route and mid-route stop fares upfront so both locals and Lake Tana visitors pay transparently.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs transition hover:border-amber-300 hover:shadow-sm"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How Rides Work */}
      <section id="how-rides-work" className="bg-[#FFF8EC] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-extrabold tracking-widest text-amber-700 uppercase">
              {tr(lang, 'How it works')}
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-slate-900">
              {isAm
                ? 'በሶስት ቀላል እርምጃዎች ይክፈሉ'
                : 'From seat-back scan to confirmed ride in three steps'}
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Driver registers & posts QR',
                desc: 'Drivers install the TarifPay mobile app, register their bajaj or taxi, download their personal QR code, and stick it on the seat back.',
              },
              {
                step: '02',
                title: 'Passenger scans & picks seat',
                desc: 'Scan the QR sticker on the seat back to open the driver’s live trip directly and choose your seat or mid-route stop.',
              },
              {
                step: '03',
                title: 'Enter phone & pay with AddisPay',
                desc: 'Type your phone number right inside checkout, complete payment via AddisPay, and the driver hears instant spoken confirmation.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-3xl border border-amber-200/70 bg-white p-6 shadow-2xs"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FDB82B] font-display text-sm font-extrabold text-[#2B1D00]">
                  {item.step}
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Drivers & Riders */}
      <section
        id="drivers-riders"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-2xs">
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-900">
              <Users className="h-3.5 w-3.5" />
              <span>For Bahir Dar Riders &amp; Guests</span>
            </div>
            <h3 className="mt-4 font-display text-2xl font-bold text-slate-900">
              Smooth rides from Lake Tana to downtown
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-slate-600">
              {[
                'Scan and pick your seat immediately without upfront sign-up friction',
                'See vehicle plate, driver name, and exact corridor fare before paying',
                'Choose mid-route stops across Kebele 14, Piazza, Poly, and Menaheria',
                'Notify drivers cleanly with “ጫፍ ወራጅ አለ” and earn TarifPay Coins',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl bg-[#0F172A] p-8 text-white shadow-sm">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FDB82B]/20 px-3 py-1 text-xs font-bold text-[#FDB82B]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>For Drivers &amp; Vehicle Owners</span>
            </div>
            <h3 className="mt-4 font-display text-2xl font-bold">
              Eyes on the road, every fare confirmed aloud
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-slate-300">
              {[
                'Download your printable QR code sticker directly from the Profile tab',
                'Live SSE seat updates light up each seat the moment AddisPay settles',
                'Spoken Amharic & English audio announces fares and next-stop requests',
                'Manage routes, switch Basic/Advanced views, and request wallet payouts',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FDB82B]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Bahir Dar to Ethiopia Expansion */}
      <section
        id="bahir-dar-to-ethiopia"
        className="bg-gradient-to-b from-sky-50/70 to-slate-50 py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xs font-extrabold tracking-widest text-sky-700 uppercase">
            <Compass className="h-4 w-4" />
            <span>{tr(lang, 'Bahir Dar & beyond')}</span>
          </div>
          <h2 className="mt-2 font-display text-3xl font-bold text-slate-900">
            Rooted by Lake Tana &amp; the Blue Nile, scaling nationwide
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
            Like the Abay flowing out from Lake Tana across the country,
            TarifPay starts at home in Bahir Dar and grows corridor by corridor
            into Ethiopia’s regional hubs.
          </p>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                phase: 'Stage 1 · Home Base',
                title: 'Bahir Dar City & Lake Tana Corridors',
                desc: 'Active across bajaj, meter taxi, and minibus routes linking Piazza, Menaheria, Poly Campus, Kebele 14, and Abay Mado.',
              },
              {
                phase: 'Stage 2 · Regional Flow',
                title: 'Amhara & Major Regional Cities',
                desc: 'Expanding seat-back QR and AddisPay checkout to Gondar, Dessie, Hawassa, Adama, and surrounding transport hubs.',
              },
              {
                phase: 'Stage 3 · Nationwide',
                title: 'Unified Ethiopian Transit Network',
                desc: 'Connecting city transport associations, TarifPay Coin fare discounts, and fleet analytics across Ethiopia.',
              },
            ].map((p) => (
              <div
                key={p.phase}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs"
              >
                <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-900">
                  {p.phase}
                </span>
                <h3 className="mt-4 text-lg font-bold text-slate-900">
                  {p.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">{p.desc}</p>
              </div>
            ))}
          </div>

          <div
            id="partners"
            className="mt-14 rounded-3xl border border-slate-200 bg-white p-8"
          >
            <span className="text-xs font-extrabold tracking-widest text-amber-700 uppercase">
              {tr(lang, 'Partners')}
            </span>
            <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">
              Powered by Ethiopia’s digital payment &amp; messaging stack
            </h3>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                {
                  name: 'AddisPay',
                  detail: 'In-App H5 Mini App & Merchant Gateway settlement',
                },
                {
                  name: 'GeezSMS',
                  detail: 'Fast +251 SMS OTP verification for drivers and riders',
                },
                {
                  name: 'Bahir Dar & Regional Fleets',
                  detail: 'Bajaj, Meter Taxi, Dolphin, and Bus corridor support',
                },
              ].map((partner) => (
                <div
                  key={partner.name}
                  className="rounded-2xl bg-slate-50 p-4"
                >
                  <div className="font-bold text-slate-900">{partner.name}</div>
                  <div className="mt-1 text-xs text-slate-600">
                    {partner.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Start Riding CTA */}
      <section
        id="download"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="grid items-center gap-8 rounded-3xl bg-gradient-to-r from-[#0F172A] via-[#133C55] to-[#0F172A] p-8 text-white shadow-lg sm:p-12 lg:grid-cols-2">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDB82B]/20 px-3 py-1 text-xs font-bold text-[#FDB82B]">
              <Download className="h-3.5 w-3.5" />
              {tr(lang, 'Start riding')}
            </span>
            <h2 className="mt-4 font-display text-3xl font-extrabold">
              Ready to ride across Bahir Dar with TarifPay?
            </h2>
            <p className="mt-2 text-sm text-slate-300 sm:text-base">
              Enter a driver code or scan a seat-back QR sticker right now to
              pick your seat and pay your fare with AddisPay.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 lg:justify-end">
            <button
              type="button"
              onClick={onOpenApp}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#FDB82B] px-6 py-3.5 text-sm font-extrabold text-[#2B1D00] shadow-sm transition hover:bg-[#f0aa1e]"
            >
              <span>{tr(lang, 'Open app')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-amber-100/80 bg-[#FDF8F3]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <img
              src="./tarifpay_logo.png"
              alt="TarifPay"
              className="h-9 w-auto rounded-lg bg-white p-1 shadow-2xs object-contain"
            />
            <span className="font-display text-base font-bold text-slate-900">
              TarifPay
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-600 sm:gap-8">
            <button
              type="button"
              onClick={onOpenTerms}
              className="transition hover:text-slate-900"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="transition hover:text-slate-900"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={onOpenDeleteAccount}
              className="transition hover:text-slate-900"
            >
              Delete account
            </button>
          </div>

          <div className="text-xs text-slate-400">
            &copy; 2026 TarifPay · Bahir Dar, Ethiopia.
          </div>
        </div>
      </footer>
    </div>
  );
}

function PreviewSeat({
  num,
  color,
  selected = false,
}: {
  num: number;
  color: string;
  selected?: boolean;
}) {
  return (
    <div
      className={`relative flex h-10 w-full items-center justify-center rounded-xl ${color} shadow-2xs ${
        selected ? 'ring-2 ring-[#FDB82B]' : ''
      }`}
    >
      <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#FDB82B] text-[9px] font-extrabold text-slate-900">
        {num}
      </span>
    </div>
  );
}
