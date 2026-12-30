import {
  ArrowRight,
  Building2,
  ChevronDown,
  MapPin,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PublicNavbar, type PublicNavId } from '../components/PublicNavbar';
import type { Lang } from '../types';

interface SupportPageProps {
  lang: Lang;
  initialSection?: 'faq' | 'contact';
  onToggleLang: () => void;
  onGoHome: (sectionId?: string) => void;
  onOpenApp: () => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onOpenDeleteAccount: () => void;
}

interface FaqItem {
  qEn: string;
  qAm: string;
  aEn: string;
  aAm: string;
}

const BASE = import.meta.env.BASE_URL;

const FAQ_ITEMS: FaqItem[] = [
  {
    qEn: 'Do passengers need to download an app to pay?',
    qAm: 'ተሳፋሪዎች ክፍያ ለመፈጸም መተግበሪያ ማውረድ ያስፈልጋቸዋል?',
    aEn: 'No passenger app download is required. Scan the seat-back QR sticker or enter the Driver ID in your browser, pick your seat(s), and pay via AddisPay.',
    aAm: 'አይፈልግም። ከወንበሩ ጀርባ ያለውን QR በመቃኘት ወይም የአሽከርካሪ መለያ በማስገባት በቀጥታ በብራውዘር መቀመጫ መርጠው በAddisPay መክፈል ይችላሉ።',
  },
  {
    qEn: 'Which transport vehicles work on TarifPay?',
    qAm: 'TarifPay የትኞቹን የትራንስፖርት አይነቶች ይደግፋል?',
    aEn: 'TarifPay supports configured seat layouts for Bajaji, Lada, Taxi, Meter Taxi, Dolphin, Abadula, and Bus.',
    aAm: 'TarifPay ለባጃጅ፣ ላዳ፣ ታክሲ፣ ሜትር ታክሲ፣ ዶልፊን፣ አባዱላ እና አውቶብስ የተዘጋጁ የመቀመጫ አቀማመጦችን ይደግፋል።',
  },
  {
    qEn: 'Can I select or deselect multiple seats in one payment?',
    qAm: 'በአንድ ክፍያ ከአንድ በላይ መቀመጫ መምረጥ ወይም መቀየር ይቻላል?',
    aEn: 'Yes. Passengers can tap multiple available seats (or unselect a seat before paying) and settle them together with AddisPay.',
    aAm: 'አዎ። ተሳፋሪዎች ብዙ ነፃ መቀመጫዎችን በመምረጥ ወይም ሳይከፍሉ በፊት በመቀየር ለሁሉም በአንድ ጊዜ በAddisPay መክፈል ይችላሉ።',
  },
  {
    qEn: 'How do drivers verify paid seats?',
    qAm: 'አሽከርካሪዎች የተከፈሉ መቀመጫዎችን እንዴት ያረጋግጣሉ?',
    aEn: 'Once AddisPay confirms payment, the live seat map updates and the Driver App announces confirmation out loud in Amharic or English.',
    aAm: 'AddisPay ክፍያውን ሲያረጋግጥ የመቀመጫ ካርታው በቀጥታ ይዘመናል እንዲሁም የአሽከርካሪው መተግበሪያ በአማርኛ ወይም በእንግሊዝኛ በድምፅ ያሳውቃል።',
  },
  {
    qEn: 'How do Rewards Campaign entries work?',
    qAm: 'የሽልማት ዘመቻ ዕጣዎች እንዴት ይሰላሉ?',
    aEn: 'During an active, approved campaign, 1 successfully paid seat gives 1 passenger entry and 1 backend-verified completed trip gives 1 driver entry in separate draws.',
    aAm: 'በንቁ ዘመቻ ወቅት 1 የተከፈለ መቀመጫ 1 የተሳፋሪ ዕጣ፣ በሲስተም የተረጋገጠ 1 ሙሉ መስመር ጉዞ ደግሞ 1 የአሽከርካሪ ዕጣ በተናጠል ዕጣ አወጣጥ ያስገኛል።',
  },
];

export function SupportPage({
  lang,
  initialSection = 'faq',
  onToggleLang,
  onGoHome,
  onOpenApp,
  onOpenTerms,
  onOpenPrivacy,
  onOpenDeleteAccount,
}: SupportPageProps) {
  const isAm = lang === 'am';
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useEffect(() => {
    if (initialSection === 'contact') {
      const el = document.getElementById('contact-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [initialSection]);

  const handleNavSelect = (id: PublicNavId | 'download') => {
    if (id === 'contact') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    onGoHome(id);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FC] text-[#0B2239] leading-[1.6] overflow-x-clip">
      <PublicNavbar
        lang={lang}
        activeId="contact"
        onToggleLang={onToggleLang}
        onSelectNav={handleNavSelect}
      />

      {/* Main Combined FAQ & Contact Us Content */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="mb-10 text-center">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B2239] sm:text-4xl">
            {isAm ? 'ተደጋጋሚ ጥያቄዎች እና አድራሻ' : 'FAQ & Contact Us'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            {isAm
              ? 'ስለ TarifPay ዋና ዋና ጥያቄዎች መልስ እና የባህር ዳር መረጃችንን በአንድ ገጽ ያግኙ።'
              : 'Find answers to common questions about TarifPay and our Bahir Dar headquarters in one place.'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* FAQ Section */}
          <section
            id="faq-section"
            className="scroll-mt-8 lg:col-span-7 rounded-3xl bg-white p-6 sm:p-8 shadow-sm"
          >
            <div className="flex items-center gap-4 mb-6">
              <img
                src={`${BASE}images/badge-faq.png`}
                alt="FAQ"
                className="h-14 w-14 shrink-0 object-contain"
              />
              <div>
                <h2 className="font-display text-xl font-extrabold text-[#0B2239] sm:text-2xl">
                  {isAm ? 'ተደጋጋሚ ጥያቄዎች (FAQ)' : 'Frequently Asked Questions'}
                </h2>
                <p className="text-xs sm:text-sm font-medium text-slate-500">
                  {isAm
                    ? 'ስለ ክፍያ፣ መቀመጫ እና የዘመቻ ዕጣዎች'
                    : 'Payments, seat selection, and campaign entries'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.qEn}
                    className="rounded-2xl bg-[#F8FAFC] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-xs sm:text-sm font-bold text-[#0B2239] hover:bg-slate-100/70 transition"
                    >
                      <span>{isAm ? item.qAm : item.qEn}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-1 text-xs sm:text-sm leading-[1.6] text-slate-600">
                        {isAm ? item.aAm : item.aEn}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Contact Us Section */}
          <section
            id="contact-section"
            className="scroll-mt-8 lg:col-span-5 overflow-hidden rounded-3xl bg-white shadow-sm"
          >
            <div className="relative h-48 w-full overflow-hidden">
              <img
                src={`${BASE}images/bahir-dar-tana-hero.jpg`}
                alt="Bahir Dar Lake Tana shoreline"
                className="h-full w-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent"
              />
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div>
                <h2 className="font-display text-xl font-extrabold text-[#0B2239] sm:text-2xl">
                  {isAm ? 'ያግኙን' : 'Contact Us'}
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-slate-500">
                  {isAm ? 'ባህር ዳር · ኢትዮጵያ' : 'Bahir Dar · Ethiopia'}
                </p>
              </div>

              <div className="space-y-3 text-sm font-medium text-slate-700">
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[#0B2239]" />
                  <span>{isAm ? 'ባህር ዳር፣ ኢትዮጵያ' : 'Bahir Dar, Ethiopia'}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Building2 className="h-4 w-4 shrink-0 text-[#0B2239]" />
                  <span>Enqopa Technologies PLC</span>
                </div>
              </div>

              <p className="rounded-2xl bg-[#F8FAFC] p-4 text-xs leading-[1.6] text-slate-600">
                {isAm
                  ? 'TarifPay በEnqopa Technologies PLC በባህር ዳር የተገነባ የዲጂታል ትራንስፖርት ክፍያ ስርዓት ነው። ይፋዊ የድጋፍ ስልክ እና ኢሜይል አድራሻዎች ሲጠናቀቁ እዚህ ይገለጻሉ።'
                  : 'TarifPay is developed in Bahir Dar, Ethiopia by Enqopa Technologies PLC. Public support phone and email channels will be listed here once finalized.'}
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F59E0B] px-5 py-2.5 text-xs font-extrabold text-[#0B2239] transition hover:bg-[#fbbf24]"
                >
                  <span>{isAm ? 'ጉዞ ይቀላቀሉ' : 'Join a Ride'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenDeleteAccount}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0B2239] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#133556]"
                >
                  <span>{isAm ? 'መለያ መሰረዝ' : 'Delete Account'}</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Compact Footer */}
      <footer className="bg-[#0B2239] text-white">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-6 text-xs text-slate-300 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" onClick={onOpenPrivacy} className="hover:text-[#F59E0B] transition">
              {isAm ? 'የግላዊነት ፖሊሲ' : 'Privacy Policy'}
            </button>
            <span className="text-white/25">|</span>
            <button type="button" onClick={onOpenTerms} className="hover:text-[#F59E0B] transition">
              {isAm ? 'የአገልግሎት ውሎች' : 'Terms & Conditions'}
            </button>
            <span className="text-white/25">|</span>
            <button type="button" onClick={onOpenDeleteAccount} className="hover:text-[#F59E0B] transition">
              {isAm ? 'መለያ መሰረዝ' : 'Delete Account'}
            </button>
          </div>
          <div className="text-slate-400">
            &copy; 2026 TarifPay. {isAm ? 'መብቱ በህግ የተጠበቀ ነው።' : 'All rights reserved.'}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default SupportPage;
