import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CarFront,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Landmark,
  MapPin,
  Menu,
  Pause,
  Play,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Lang, PublicBannerItem } from '../types';

export interface LandingPageProps {
  lang: Lang;
  onToggleLang: () => void;
  onOpenApp: () => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onOpenDeleteAccount: () => void;
}

interface CampaignPrizeSummary {
  participantType: 'PASSENGER' | 'DRIVER';
  prizeName: string;
  prizeDescription?: string | null;
}

interface PublicCampaignSummary {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  status: string;
  startDate: string;
  endDate: string;
  durationDays?: number;
  prizes?: CampaignPrizeSummary[];
}

interface PublicCampaignResponse {
  activeCampaign: PublicCampaignSummary | null;
  latestClosedCampaign?: PublicCampaignSummary | null;
}

interface FaqItem {
  qEn: string;
  qAm: string;
  aEn: string;
  aAm: string;
}

const BASE = import.meta.env.BASE_URL;

const ASSETS = {
  icon: `${BASE}tarifpay_icon.png`,
  heroBg: `${BASE}images/hero-bahir-dar-transport.jpg`,
  heroPhone: `${BASE}images/hero-phone-in-hand.png`,
  badgeSecure: `${BASE}images/badge-secure-payments.png`,
  badgeFast: `${BASE}images/badge-fast-easy.png`,
  badgeTransport: `${BASE}images/badge-transport-options.png`,
  badgeRewards: `${BASE}images/badge-exciting-rewards.png`,
  badgePartners: `${BASE}images/badge-trusted-partners.png`,
  badgeFaq: `${BASE}images/badge-faq.png`,
  step1: `${BASE}images/step1-scan-qr-hand.png`,
  step2: `${BASE}images/step2-payment-phone.png`,
  step3: `${BASE}images/step3-confirmation.png`,
  rewardsTrophy: `${BASE}images/rewards-trophy.jpg`,
  rewardsCars: `${BASE}images/rewards-cars-banner.jpg`,
  passengerPhoto: `${BASE}images/passenger-card-photo.jpg`,
  driverPhoto: `${BASE}images/driver-card-photo.jpg`,
  tanaBanner: `${BASE}images/bahir-dar-tana-hero.jpg`,
  enqopaLogo: `${BASE}images/enqopa_logo.png`,
};

interface BannerSlide {
  id: string;
  image: string;
  textEn: string;
  textAm: string;
  buttonEn: string | null;
  buttonAm: string | null;
  action: 'rewards' | 'join' | 'drivers' | 'none';
  durationSeconds: number;
}

const BANNER_SLIDES: BannerSlide[] = [
  {
    id: 'rewards',
    image: `${BASE}images/banner-rewards.jpg`,
    textEn: 'Pay, Win a Car! Campaign coming soon, subject to approval.',
    textAm: 'ይክፈሉ፣ መኪና ያሸንፉ! ዘመቻው በቅርቡ ይጀመራል (በፍቃድ ላይ የተመሰረተ)።',
    buttonEn: 'See rules',
    buttonAm: 'ደንቦችን ይመልከቱ',
    action: 'rewards',
    durationSeconds: 5,
  },
  {
    id: 'passengers',
    image: `${BASE}images/banner-passengers.jpg`,
    textEn: 'Scan, pay, ride. No app download needed.',
    textAm: 'ስካን ያድርጉ፣ ይክፈሉ፣ ይጓዙ። ምንም መተግበሪያ ማውረድ አያስፈልግም።',
    buttonEn: 'Join a Ride',
    buttonAm: 'ጉዞ ይቀላቀሉ',
    action: 'join',
    durationSeconds: 5,
  },
  {
    id: 'drivers',
    image: `${BASE}images/banner-drivers.jpg`,
    textEn: 'Drivers, get instant payment confirmation.',
    textAm: 'አሽከርካሪዎች፣ የክፍያ ማረጋገጫ ወዲያውኑ ያግኙ።',
    buttonEn: 'Learn More',
    buttonAm: 'ተጨማሪ እወቅ',
    action: 'drivers',
    durationSeconds: 5,
  },
];

function mapApiBannerToSlide(b: PublicBannerItem): BannerSlide {
  const actionMap: Record<PublicBannerItem['buttonAction'], BannerSlide['action']> = {
    NONE: 'none',
    SCROLL_REWARDS: 'rewards',
    JOIN_RIDE: 'join',
    SCROLL_DRIVERS: 'drivers',
  };
  return {
    id: b.id,
    image: b.imageDataUrl,
    textEn: b.titleEn,
    textAm: b.titleAm,
    buttonEn: b.buttonLabelEn,
    buttonAm: b.buttonLabelAm,
    action: actionMap[b.buttonAction] ?? 'none',
    durationSeconds: Math.min(60, Math.max(2, b.durationSeconds || 5)),
  };
}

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

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Observes a container once via IntersectionObserver and fails open (always visible)
 * if reduced motion is enabled, IntersectionObserver is unavailable, or an error occurs.
 */
function useRevealOnce<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (!('IntersectionObserver' in window)) return true;
    return prefersReducedMotion();
  });

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }

    try {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        setVisible(true);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setVisible(true);
              observer.disconnect();
              break;
            }
          }
        },
        {
          threshold: 0.05,
          rootMargin: '0px 0px -30px 0px',
        },
      );

      observer.observe(el);
      return () => observer.disconnect();
    } catch {
      setVisible(true);
      return undefined;
    }
  }, [visible]);

  return { ref, visible };
}

function formatShortDate(iso: string, lang: Lang): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(lang === 'am' ? 'am-ET' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function SectionHeading({
  titleEn,
  accentEn,
  titleAfterEn = '',
  subtitleAm,
}: {
  titleEn: string;
  accentEn?: string;
  titleAfterEn?: string;
  subtitleAm: string;
}) {
  return (
    <div className="text-center">
      <div className="mx-auto flex max-w-2xl items-center justify-center gap-3 sm:gap-4 px-2">
        <span
          aria-hidden="true"
          className="h-[1.5px] min-w-[20px] flex-1 max-w-[140px] bg-gradient-to-r from-transparent to-[#F59E0B]/80"
        />
        <h2 className="font-display text-xl sm:text-3xl font-extrabold tracking-tight text-[#0B2239]">
          {titleEn}
          {accentEn ? <span className="text-[#F59E0B]">{accentEn}</span> : null}
          {titleAfterEn}
        </h2>
        <span
          aria-hidden="true"
          className="h-[1.5px] min-w-[20px] flex-1 max-w-[140px] bg-gradient-to-l from-transparent to-[#F59E0B]/80"
        />
      </div>
      <p className="mt-1.5 text-sm font-bold text-[#0B2239]/85 sm:text-base">
        {subtitleAm}
      </p>
    </div>
  );
}

export function LandingPage({
  lang,
  onToggleLang,
  onOpenApp,
  onOpenTerms,
  onOpenPrivacy,
  onOpenDeleteAccount,
}: LandingPageProps) {
  const isAm = lang === 'am';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'passenger' | 'driver' | 'faq' | 'contact' | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [campaignData, setCampaignData] = useState<PublicCampaignResponse | null>(null);

  const featuresReveal = useRevealOnce<HTMLElement>();
  const howItWorksReveal = useRevealOnce<HTMLElement>();
  const rewardsReveal = useRevealOnce<HTMLElement>();
  const cardsReveal = useRevealOnce<HTMLElement>();
  const partnersReveal = useRevealOnce<HTMLElement>();
  const bottomReveal = useRevealOnce<HTMLElement>();

  const [loadedSlideIds, setLoadedSlideIds] = useState<string[]>([]);
  const [apiBanners, setApiBanners] = useState<BannerSlide[] | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);
  const [isBannerHovered, setIsBannerHovered] = useState(false);
  const [isBannerFocused, setIsBannerFocused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => prefersReducedMotion());
  const bannerTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduceMotion(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ banners: PublicBannerItem[] }>('/campaigns/banners')
      .then((res) => {
        if (!active) return;
        const mapped = Array.isArray(res?.banners)
          ? res.banners.map(mapApiBannerToSlide)
          : [];
        setApiBanners(mapped);
      })
      .catch(() => {
        if (active) setApiBanners([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const sourceSlides =
    apiBanners && apiBanners.length > 0 ? apiBanners : BANNER_SLIDES;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    setLoadedSlideIds([]);
    sourceSlides.forEach((slide) => {
      const img = new Image();
      img.onload = () => {
        if (!active) return;
        setLoadedSlideIds((prev) => (prev.includes(slide.id) ? prev : [...prev, slide.id]));
      };
      img.onerror = () => {
        if (!active) return;
        setLoadedSlideIds((prev) => prev.filter((id) => id !== slide.id));
      };
      img.src = slide.image;
    });
    return () => {
      active = false;
    };
  }, [sourceSlides]);

  const visibleSlides = sourceSlides.filter((s) => loadedSlideIds.includes(s.id));
  const safeSlideIdx = visibleSlides.length > 0 ? activeSlideIdx % visibleSlides.length : 0;
  const activeSlideDurationMs =
    (visibleSlides[safeSlideIdx]?.durationSeconds ?? 5) * 1000;

  useEffect(() => {
    if (
      visibleSlides.length <= 1 ||
      isBannerPaused ||
      isBannerHovered ||
      isBannerFocused ||
      reduceMotion
    ) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setActiveSlideIdx((prev) => (prev + 1) % visibleSlides.length);
    }, activeSlideDurationMs);
    return () => window.clearTimeout(timer);
  }, [
    safeSlideIdx,
    activeSlideDurationMs,
    visibleSlides.length,
    isBannerPaused,
    isBannerHovered,
    isBannerFocused,
    reduceMotion,
  ]);

  useEffect(() => {
    let active = true;
    apiRequest<PublicCampaignResponse>('/campaigns/active')
      .then((res) => {
        if (active) setCampaignData(res);
      })
      .catch(() => {
        if (active) setCampaignData(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const navItems = [
    { id: 'hero', label: isAm ? 'መነሻ' : 'Home', active: true },
    { id: 'how-it-works', label: isAm ? 'አሰራሩ' : 'How It Works', active: false },
    {
      id: 'drivers-passengers',
      label: isAm ? 'ተሳፋሪዎችና አሽከርካሪዎች' : 'Passengers & Drivers',
      active: false,
    },
    { id: 'rewards', label: isAm ? 'ሽልማቶች' : 'Rewards', active: false },
    { id: 'partners', label: isAm ? 'አጋሮች' : 'Partners', active: false },
    { id: 'faq', label: isAm ? 'ጥያቄዎች' : 'FAQ', active: false },
    { id: 'contact', label: isAm ? 'አግኙን' : 'Contact', active: false },
  ];

  const trustBadges = [
    {
      img: ASSETS.badgeSecure,
      titleEn: 'Secure Payments',
      titleAm: 'ታማኝ ክፍያ',
    },
    {
      img: ASSETS.badgeFast,
      titleEn: 'Fast & Easy',
      titleAm: 'ፈጣን እና ቀላል',
    },
    {
      img: ASSETS.badgeTransport,
      titleEn: 'All Transport Options',
      titleAm: 'ሁሉም የትራንስፖርት አማራጮች',
    },
    {
      img: ASSETS.badgeRewards,
      titleEn: 'Exciting Rewards',
      titleAm: 'አስደሳች ሽልማት',
    },
    {
      img: ASSETS.badgePartners,
      titleEn: 'Trusted Partners',
      titleAm: 'ታማኝ አጋሮች',
    },
  ];

  const steps = [
    {
      num: '1',
      img: ASSETS.step1,
      blendMultiply: true,
      titleEn: 'Scan or Choose',
      titleAm: 'QR ይቃኙ ወይም ይምረጡ',
    },
    {
      num: '2',
      img: ASSETS.step2,
      blendMultiply: false,
      titleEn: 'Pay Securely via AddisPay',
      titleAm: 'በአስተማማኝ መንገድ ይክፈሉ',
    },
    {
      num: '3',
      img: ASSETS.step3,
      blendMultiply: false,
      titleEn: 'Get Confirmation',
      titleAm: 'ማረጋገጫ ያግኙ',
    },
  ];

  const activeCampaign = campaignData?.activeCampaign ?? null;
  const passengerPrize = activeCampaign?.prizes?.find((p) => p.participantType === 'PASSENGER');
  const driverPrize = activeCampaign?.prizes?.find((p) => p.participantType === 'DRIVER');

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F5F8FC] text-[#0B2239] leading-[1.6]">
      <style>{`
        @keyframes tpHeroFromLeft {
          from {
            opacity: 0;
            transform: translate3d(-28px, 0, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        @keyframes tpHeroFromRight {
          from {
            opacity: 0;
            transform: translate3d(28px, 0, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        @keyframes tpHeroPhoneFloat {
          0%, 100% {
            transform: translate3d(0, 0, 0);
          }
          50% {
            transform: translate3d(0, -7px, 0);
          }
        }
        .tp-hero-text {
          animation: tpHeroFromLeft 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .tp-hero-phone {
          animation:
            tpHeroFromRight 600ms cubic-bezier(0.22, 1, 0.36, 1) 120ms both,
            tpHeroPhoneFloat 4.5s ease-in-out 750ms infinite;
        }
        .tp-reveal {
          transition-property: opacity, transform;
          transition-duration: 600ms;
          transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
          will-change: opacity, transform;
        }
        .tp-reveal-hidden {
          opacity: 0;
          transform: translate3d(0, 24px, 0);
        }
        .tp-reveal-left-hidden {
          opacity: 0;
          transform: translate3d(-28px, 0, 0);
        }
        .tp-reveal-right-hidden {
          opacity: 0;
          transform: translate3d(28px, 0, 0);
        }
        .tp-reveal-visible {
          opacity: 1;
          transform: translate3d(0, 0, 0);
        }
        .tp-hover-card {
          transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 280ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .tp-hover-card:hover {
          transform: translate3d(0, -4px, 0);
          box-shadow: 0 16px 32px -12px rgba(11, 34, 57, 0.14);
        }
        .tp-hover-btn {
          transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms cubic-bezier(0.22, 1, 0.36, 1), background-color 200ms ease;
        }
        .tp-hover-btn:hover {
          transform: translate3d(0, -2px, 0);
        }
        @media (prefers-reduced-motion: reduce) {
          .tp-hero-text,
          .tp-hero-phone {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
          .tp-reveal,
          .tp-hover-card,
          .tp-hover-btn {
            transition: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
          .tp-reveal-hidden,
          .tp-reveal-left-hidden,
          .tp-reveal-right-hidden,
          .tp-hover-card:hover,
          .tp-hover-btn:hover {
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* TOP CAMPAIGN BANNER SLIDER (compact bar above navbar; renders only loaded slides) */}
      {visibleSlides.length > 0 && (
        <section
          aria-roledescription="carousel"
          aria-label={isAm ? 'የዘመቻ ማስታወቂያዎች' : 'Campaign highlights'}
          onMouseEnter={() => setIsBannerHovered(true)}
          onMouseLeave={() => setIsBannerHovered(false)}
          onFocusCapture={() => setIsBannerFocused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsBannerFocused(false);
            }
          }}
          onTouchStart={(e) => {
            bannerTouchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const startX = bannerTouchStartX.current;
            const endX = e.changedTouches[0]?.clientX;
            bannerTouchStartX.current = null;
            if (startX === null || endX === undefined || visibleSlides.length <= 1) return;
            const deltaX = endX - startX;
            if (Math.abs(deltaX) < 40) return;
            setActiveSlideIdx((prev) =>
              deltaX < 0
                ? (prev + 1) % visibleSlides.length
                : (prev - 1 + visibleSlides.length) % visibleSlides.length,
            );
          }}
          className="relative w-full h-[108px] sm:h-[84px] md:h-[88px] overflow-hidden bg-[#07182B] text-white border-b border-white/10 touch-pan-y select-none"
        >
          {visibleSlides.map((slide, idx) => {
            const isCurrent = idx === safeSlideIdx;
            const handleSlideAction = () => {
              if (slide.action === 'rewards') scrollToSection('rewards');
              else if (slide.action === 'join') onOpenApp();
              else scrollToSection('drivers-passengers');
            };
            return (
              <div
                key={slide.id}
                aria-hidden={!isCurrent}
                className={`absolute inset-0 ${
                  reduceMotion ? '' : 'transition-opacity duration-700 ease-out'
                } ${
                  isCurrent ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                <div className="relative mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-10 sm:px-14">
                  {/* Left: Real HTML Headline & Action Button */}
                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 min-w-0 flex-1 pr-2">
                    <h2 className="font-display text-xs sm:text-sm md:text-base font-extrabold leading-snug text-white line-clamp-2 sm:line-clamp-1">
                      {isAm ? slide.textAm : slide.textEn}
                    </h2>
                    {slide.action !== 'none' && (slide.buttonEn || slide.buttonAm) && (
                      <button
                        type="button"
                        tabIndex={isCurrent ? 0 : -1}
                        onClick={handleSlideAction}
                        className="tp-hover-btn inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-[#F59E0B] px-3.5 py-1.5 text-[11px] sm:text-xs font-extrabold text-[#0B2239] shadow-sm hover:bg-[#fbbf24]"
                      >
                        <span>
                          {isAm
                            ? slide.buttonAm || slide.buttonEn
                            : slide.buttonEn || slide.buttonAm}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Right: Compact Blended Banner Visual (not overly wide/tall) */}
                  <div className="relative h-full w-28 sm:w-48 md:w-64 shrink-0 overflow-hidden">
                    <img
                      src={slide.image}
                      alt={isAm ? slide.textAm : slide.textEn}
                      onError={() =>
                        setLoadedSlideIds((prev) => prev.filter((id) => id !== slide.id))
                      }
                      style={{
                        maskImage:
                          'linear-gradient(to right, transparent 0%, #000 24%, #000 84%, transparent 100%)',
                        WebkitMaskImage:
                          'linear-gradient(to right, transparent 0%, #000 24%, #000 84%, transparent 100%)',
                      }}
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {visibleSlides.length > 1 && (
            <>
              <button
                type="button"
                aria-label={isAm ? 'ቀዳሚ ስላይድ' : 'Previous slide'}
                onClick={() =>
                  setActiveSlideIdx(
                    (prev) => (prev - 1 + visibleSlides.length) % visibleSlides.length,
                  )
                }
                className="absolute left-1.5 sm:left-3 top-1/2 -translate-y-1/2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-[#0B2239]/80 text-white transition hover:bg-[#F59E0B] hover:text-[#0B2239]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label={isAm ? 'ቀጣይ ስላይድ' : 'Next slide'}
                onClick={() =>
                  setActiveSlideIdx((prev) => (prev + 1) % visibleSlides.length)
                }
                className="absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-[#0B2239]/80 text-white transition hover:bg-[#F59E0B] hover:text-[#0B2239]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full bg-[#0B2239]/85 px-2.5 py-0.5 backdrop-blur-xs">
                <div className="flex items-center gap-1">
                  {visibleSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      aria-label={`Slide ${idx + 1}`}
                      aria-current={idx === safeSlideIdx ? 'true' : undefined}
                      onClick={() => setActiveSlideIdx(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === safeSlideIdx
                          ? 'w-4 bg-[#F59E0B]'
                          : 'w-1.5 bg-white/45 hover:bg-white/75'
                      }`}
                    />
                  ))}
                </div>

                <span aria-hidden="true" className="h-2.5 w-px bg-white/25" />

                <button
                  type="button"
                  onClick={() => setIsBannerPaused((p) => !p)}
                  aria-label={
                    isBannerPaused
                      ? isAm
                        ? 'ስላይዱን አስቀጥል'
                        : 'Play slides'
                      : isAm
                        ? 'ስላይዱን አቁም'
                        : 'Pause slides'
                  }
                  className="inline-flex items-center justify-center text-white/90 hover:text-[#F59E0B] transition"
                >
                  {isBannerPaused ? (
                    <Play className="h-3 w-3" />
                  ) : (
                    <Pause className="h-3 w-3" />
                  )}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* Static Deep Navy Header */}
      <header className="relative z-40 w-full bg-[#0B2239]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => scrollToSection('hero')}
            className="flex items-center gap-2 shrink-0 text-left focus:outline-none"
          >
            <img
              src={ASSETS.icon}
              alt="TarifPay"
              className="h-7 w-auto object-contain sm:h-8"
            />
            <span className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              <span className="text-white">Tarif</span>
              <span className="text-[#F59E0B]">Pay</span>
            </span>
          </button>

          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-1 text-[13px] font-medium text-white/90"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={
                  item.active
                    ? 'rounded-lg bg-[#F59E0B] px-3.5 py-1.5 font-bold text-[#0B2239] shadow-sm transition hover:bg-[#fbbf24]'
                    : 'rounded-lg px-2.5 py-1.5 text-white/85 transition hover:bg-white/10 hover:text-white'
                }
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={isAm ? 'Switch to English' : 'Switch to Amharic'}
              title={isAm ? 'Switch to English' : 'ወደ አማርኛ ቀይር'}
              className="tp-hover-btn inline-flex min-w-[46px] items-center justify-center rounded-full border border-[#F59E0B]/70 bg-white/10 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-[#F59E0B] hover:bg-[#F59E0B] hover:text-[#0B2239]"
            >
              {isAm ? 'አማ' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => setInfoModal('driver')}
              className="tp-hover-btn hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-1.5 text-xs font-bold text-[#0B2239] shadow-md hover:bg-[#fbbf24] sm:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>{isAm ? 'መተግበሪያ አውርድ' : 'Download App'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="inline-flex lg:hidden items-center justify-center rounded-lg border border-white/15 bg-white/10 p-2 text-white transition hover:bg-white/20"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-white/10 bg-[#0B2239] px-4 py-3">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-white/90 hover:bg-white/10"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setInfoModal('driver');
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-sm font-bold text-[#0B2239]"
              >
                <Download className="h-4 w-4" />
                <span>{isAm ? 'መተግበሪያ አውርድ' : 'Download App'}</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 1. HERO SECTION */}
      <section
        id="hero"
        className="scroll-mt-16 relative overflow-hidden bg-[#0B2239] text-white"
      >
        <div className="mx-auto max-w-[1440px]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
            {/* Left Copy Column */}
            <div className="tp-hero-text relative z-20 px-4 pt-8 pb-7 sm:px-6 lg:col-span-6 lg:py-10 xl:py-12 lg:pl-8 lg:pr-4">
              <div className="font-display text-4xl font-extrabold italic tracking-tight sm:text-5xl xl:text-[3.35rem] leading-[1.02]">
                <span className="text-white">Tarif</span>
                <span className="text-[#F59E0B]">Pay</span>
              </div>

              <h1 className="font-display mt-2.5 text-2xl font-extrabold italic leading-tight text-white sm:text-3xl xl:text-[2.15rem]">
                {isAm ? (
                  <>
                    በባህር ዳር የህዝብ <span className="text-[#F59E0B]">ትራንስፖርት</span>
                    <br className="hidden sm:inline" /> ክፍያን በዲጂታል መንገድ!
                  </>
                ) : (
                  <>
                    Smart Transport Payment <br className="hidden sm:inline" />
                    for a <span className="text-[#F59E0B]">Cashless</span> Bahir Dar!
                  </>
                )}
              </h1>

              <p className="mt-3.5 text-lg font-bold leading-snug text-slate-100 sm:text-xl xl:text-[1.45rem]">
                {isAm ? (
                  <>
                    Smart Transport Payment for a Cashless Bahir Dar!
                  </>
                ) : (
                  <>
                    በባህር ዳር የህዝብ ትራንስፖርት
                    <br />
                    ክፍያን በዲጂታል መንገድ!
                  </>
                )}
              </p>

              {/* Two Action Buttons */}
              <div className="mt-6 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="tp-hover-btn inline-flex items-center gap-2 rounded-full bg-[#F59E0B] px-5 py-3 text-xs font-extrabold text-[#0B2239] shadow-lg shadow-[#F59E0B]/20 hover:bg-[#fbbf24] sm:text-sm"
                >
                  <CarFront className="h-4 w-4 shrink-0" />
                  <span>{isAm ? 'ጉዞ ይቀላቀሉ' : 'Join a Ride'}</span>
                  <span className="text-base leading-none">&rsaquo;</span>
                </button>

                <button
                  type="button"
                  onClick={() => setInfoModal('driver')}
                  className="tp-hover-btn inline-flex items-center gap-2 rounded-full border border-white/45 bg-white/10 px-5 py-3 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 sm:text-sm"
                >
                  <User className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                  <span>
                    {isAm ? 'የአሽከርካሪ መተግበሪያ አውርድ' : 'Download Driver App'}
                  </span>
                  <span className="text-base leading-none">&rsaquo;</span>
                </button>
              </div>
            </div>

            {/* Right Visual Stage (Curved Gold Sweep + Bahir Dar Photo + Clean Single-Screen Phone) */}
            <div className="relative lg:col-span-6 h-[300px] sm:h-[370px] lg:h-[430px] xl:h-[465px]">
              <div className="relative h-full w-full overflow-hidden">
                <img
                  src={ASSETS.heroBg}
                  alt="Bahir Dar lakeside transport along Lake Tana"
                  className="h-full w-full object-cover object-center"
                />

                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 500"
                  preserveAspectRatio="none"
                  className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 h-full w-24 xl:w-28 z-10"
                >
                  <path
                    d="M0,0 L72,0 C14,155 24,350 96,500 L0,500 Z"
                    fill="#0B2239"
                  />
                  <path
                    d="M72,0 C14,155 24,350 96,500"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="18"
                    strokeLinecap="round"
                  />
                </svg>

                <div className="absolute top-3 left-6 sm:top-5 sm:left-16 lg:left-24 z-10 -rotate-6 select-none pointer-events-none">
                  <div
                    style={{
                      fontFamily: "'Segoe Script', 'Brush Script MT', 'Outfit', cursive",
                    }}
                    className="text-center font-extrabold leading-none text-[#0B2239] drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]"
                  >
                    <div className="text-xl sm:text-2xl xl:text-[1.7rem]">Bahir Dar</div>
                    <div className="text-2xl sm:text-3xl xl:text-[2rem] text-[#0B2239]">
                      Go <span className="text-[#0369A1]">Digital!</span>
                    </div>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 180 18"
                    className="mx-auto -mt-0.5 h-3 w-36 sm:w-44"
                  >
                    <path
                      d="M6,12 Q90,3 174,10"
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>

              {/* Hero Phone In Hand (comes in from right on load, then gently floats) */}
              <div className="tp-hero-phone pointer-events-none select-none absolute bottom-0 right-1 sm:right-4 lg:right-5 z-20 w-[185px] sm:w-[240px] lg:w-[265px] xl:w-[290px] aspect-[3/4]">
                <img
                  src={ASSETS.heroPhone}
                  alt="TarifPay QR scan and Payment Successful confirmation"
                  className="h-full w-full object-contain block drop-shadow-2xl"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 5-COLUMN FEATURE STRIP */}
      <section
        ref={featuresReveal.ref}
        aria-label="Highlights"
        className={`tp-reveal relative z-30 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-6 pb-6 lg:pt-8 lg:pb-10 ${featuresReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
          }`}
      >
        <div className="tp-hover-card rounded-2xl bg-white px-4 py-5 shadow-xl shadow-[#0B2239]/8 sm:px-8 sm:py-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
            {trustBadges.map((item, idx) => (
              <div
                key={item.titleEn}
                style={{ transitionDelay: featuresReveal.visible ? `${idx * 100}ms` : '0ms' }}
                className={`tp-reveal flex flex-col items-center justify-start gap-2 text-center p-2 lg:px-3 ${
                  idx === trustBadges.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                } ${featuresReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'}`}
              >
                <img
                  src={item.img}
                  alt={item.titleEn}
                  className="h-11 w-11 shrink-0 object-contain"
                  loading="lazy"
                />
                <div className="min-w-0">
                  <div className="font-display text-xs sm:text-[13px] font-extrabold text-[#0B2239] leading-[1.4]">
                    {isAm ? item.titleAm : item.titleEn}
                  </div>
                  <div className="mt-0.5 text-[11px] sm:text-xs font-semibold text-slate-600 leading-[1.4]">
                    {isAm ? item.titleEn : item.titleAm}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. HOW TARIFPAY WORKS? */}
      <section
        ref={howItWorksReveal.ref}
        id="how-it-works"
        className={`scroll-mt-16 tp-reveal mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8 lg:py-24 ${howItWorksReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
          }`}
      >
        <SectionHeading
          titleEn={isAm ? '' : 'How '}
          accentEn="TarifPay"
          titleAfterEn={isAm ? ' እንዴት ይሰራል?' : ' Works?'}
          subtitleAm={isAm ? 'How TarifPay Works?' : 'ታሪፍፔይ እንዴት ይሰራል?'}
        />

        <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-3 items-stretch">
          {steps.map((step, idx) => (
            <div
              key={step.num}
              style={{ transitionDelay: howItWorksReveal.visible ? `${idx * 100}ms` : '0ms' }}
              className={`tp-reveal relative flex flex-col ${howItWorksReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
                }`}
            >
              <div className="tp-hover-card relative flex-1 rounded-2xl bg-[#EBF3FB] px-7 pt-9 pb-7 text-center">
                <div className="mx-auto -mt-13 mb-4 flex h-8 w-8 items-center justify-center rounded-full bg-[#F59E0B] font-display text-sm font-extrabold text-[#0B2239] shadow">
                  {step.num}
                </div>

                <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center">
                  <img
                    src={step.img}
                    alt={step.titleEn}
                    className="h-24 w-24 object-contain"
                    loading="lazy"
                  />
                </div>

                <h3 className="font-display text-base font-extrabold text-[#0B2239]">
                  {isAm ? step.titleAm : step.titleEn}
                </h3>
                <p className="mt-1 text-xs font-bold text-slate-600 leading-[1.6]">
                  {isAm ? step.titleEn : step.titleAm}
                </p>
              </div>

              {idx < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className="hidden md:flex absolute -right-5 top-1/2 -translate-y-1/2 z-10 text-[#F59E0B]"
                >
                  <ArrowRight className="h-6 w-6 stroke-[2.75]" />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 4. REWARDS CAMPAIGN! BANNER */}
      <section
        ref={rewardsReveal.ref}
        id="rewards"
        className={`scroll-mt-16 tp-reveal mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8 lg:py-24 ${rewardsReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
          }`}
      >
        <div className="tp-hover-card relative overflow-hidden rounded-2xl bg-[#0B2239] text-white shadow-lg">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
            {/* Trophy slides in from left once (seamless radial edge fade into #0B2239) */}
            <div
              className={`tp-reveal lg:col-span-2 flex items-center justify-center px-6 py-4 lg:py-3 ${rewardsReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-left-hidden'
                }`}
            >
              <img
                src={ASSETS.rewardsTrophy}
                alt="Campaign reward trophy"
                style={{
                  maskImage:
                    'radial-gradient(ellipse 74% 78% at 50% 50%, #000 48%, transparent 95%)',
                  WebkitMaskImage:
                    'radial-gradient(ellipse 74% 78% at 50% 50%, #000 48%, transparent 95%)',
                }}
                className="h-32 sm:h-36 lg:h-40 w-auto object-contain"
                loading="lazy"
              />
            </div>

            {/* Center Campaign Copy */}
            <div className="lg:col-span-6 px-6 py-6 text-center lg:px-4">
              <div className="font-display text-xl sm:text-2xl font-extrabold italic text-white leading-tight">
                {isAm ? 'የሽልማት ዘመቻ!' : 'Rewards Campaign!'}
              </div>
              <div className="font-display mt-0.5 text-3xl sm:text-4xl font-extrabold italic text-[#F59E0B] leading-tight">
                {isAm ? 'ይክፈሉ፣ መኪና ያሸንፉ!' : 'Pay, Win a Car!'}
              </div>
              <p className="mt-2.5 text-xs sm:text-sm font-semibold text-white/95 leading-[1.6]">
                {isAm
                  ? '1 የተከፈለ መቀመጫ = 1 የተሳፋሪ ዕጣ  |  1 የተጠናቀቀ ጉዞ = 1 የአሽከርካሪ ዕጣ'
                  : '1 paid seat = 1 passenger entry  |  1 completed trip = 1 driver entry'}
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-[#FCD34D]/90 leading-[1.6]">
                {activeCampaign
                  ? isAm
                    ? `ንቁ ዘመቻ: ${activeCampaign.name} (${formatShortDate(activeCampaign.startDate, lang)} – ${formatShortDate(activeCampaign.endDate, lang)}) · የተሳፋሪ: ${passengerPrize?.prizeName || 'መኪና'} · የአሽከርካሪ: ${driverPrize?.prizeName || 'መኪና'}`
                    : `Active: ${activeCampaign.name} (${formatShortDate(activeCampaign.startDate, lang)} – ${formatShortDate(activeCampaign.endDate, lang)})`
                  : isAm
                    ? 'የዘመቻ ሁኔታ፡ በህጋዊ ፍቃድ ማረጋገጫ ሂደት ላይ (Pending Approval)'
                    : 'Campaign status: Pending official approval prior to public launch'}
              </p>
            </div>

            {/* Cars slide in from right once (soft mask fade with zero seams) */}
            <div
              style={{ transitionDelay: rewardsReveal.visible ? '100ms' : '0ms' }}
              className={`tp-reveal lg:col-span-4 relative h-36 sm:h-40 lg:h-44 overflow-hidden ${rewardsReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-right-hidden'
                }`}
            >
              <img
                src={ASSETS.rewardsCars}
                alt="Passenger and driver campaign reward cars"
                style={{
                  maskImage:
                    'linear-gradient(to right, transparent 0%, #000 28%, #000 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to right, transparent 0%, #000 28%, #000 100%)',
                }}
                className="h-full w-full object-cover object-center"
                loading="lazy"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-[#0B2239]/60 to-transparent lg:hidden"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. FOR PASSENGERS & FOR DRIVERS CARDS */}
      <section
        ref={cardsReveal.ref}
        id="drivers-passengers"
        className={`scroll-mt-16 tp-reveal mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8 lg:py-24 ${cardsReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
          }`}
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* For Passengers */}
          <div
            style={{ transitionDelay: cardsReveal.visible ? '0ms' : '0ms' }}
            className={`tp-reveal flex ${cardsReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
              }`}
          >
            <div className="tp-hover-card w-full overflow-hidden rounded-2xl bg-white shadow-sm flex flex-col sm:flex-row">
              <div className="sm:w-[44%] shrink-0 aspect-[4/3] sm:aspect-auto overflow-hidden">
                <img
                  src={ASSETS.passengerPhoto}
                  alt="Passenger using TarifPay"
                  className="h-full w-full object-cover object-center"
                  loading="lazy"
                />
              </div>

              <div className="flex-1 p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl font-extrabold text-[#0B2239]">
                    {isAm ? 'ለተሳፋሪዎች' : 'For Passengers'}
                  </h3>
                  <p className="text-sm font-bold text-[#0B2239]/80">
                    {isAm ? 'For Passengers' : 'ለተሳፋሪዎች'}
                  </p>

                  <ul className="mt-4 space-y-2.5 text-xs sm:text-sm font-medium text-slate-700 leading-[1.6]">
                    {[
                      isAm ? 'ቀላል እና አስተማማኝ የታሪፍ ክፍያ' : 'Easy and secure fare payment',
                      isAm
                        ? 'መተግበሪያ ሳያወርዱ በQR ወይም በሞባይል ይክፈሉ'
                        : 'Use QR or mobile payment (no app download)',
                      isAm ? 'ወዲያውኑ ዲጂታል ደረሰኝ ያግኙ' : 'Get instant receipt',
                      isAm ? 'አስደሳች ሽልማቶችን ያሸንፉ!' : 'Win amazing rewards!',
                    ].map((bullet) => (
                      <li key={bullet} className="flex items-center gap-2.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F59E0B] fill-amber-50" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => setInfoModal('passenger')}
                    className="tp-hover-btn inline-flex items-center gap-2 rounded-full bg-[#0B2239] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#133556]"
                  >
                    <span>{isAm ? 'ተጨማሪ እወቅ' : 'Learn More'}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#F59E0B]" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* For Drivers */}
          <div
            style={{ transitionDelay: cardsReveal.visible ? '100ms' : '0ms' }}
            className={`tp-reveal flex ${cardsReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
              }`}
          >
            <div className="tp-hover-card w-full overflow-hidden rounded-2xl bg-white shadow-sm flex flex-col sm:flex-row">
              <div className="sm:w-[44%] shrink-0 aspect-[4/3] sm:aspect-auto overflow-hidden">
                <img
                  src={ASSETS.driverPhoto}
                  alt="Driver standing beside bus"
                  className="h-full w-full object-cover object-center"
                  loading="lazy"
                />
              </div>

              <div className="flex-1 p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl font-extrabold text-[#0B2239]">
                    {isAm ? 'ለአሽከርካሪዎች' : 'For Drivers'}
                  </h3>
                  <p className="text-sm font-bold text-[#0B2239]/80">
                    {isAm ? 'For Drivers' : 'ለአሽከርካሪዎች'}
                  </p>

                  <ul className="mt-4 space-y-2.5 text-xs sm:text-sm font-medium text-slate-700 leading-[1.6]">
                    {[
                      isAm ? 'ክፍያዎችን በቀላሉ ይቀበሉ' : 'Receive payments easily',
                      isAm ? 'በቀጥታ የድምፅና የመቀመጫ ማረጋገጫ ያግኙ' : 'Get real-time confirmation',
                      isAm ? 'የሽልማት ዘመቻውን ይቀላቀሉ' : 'Join the rewards campaign',
                      isAm ? 'ከTarifPay ጋር አብረው ይደጉ' : 'Grow with TarifPay',
                    ].map((bullet) => (
                      <li key={bullet} className="flex items-center gap-2.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F59E0B] fill-amber-50" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => setInfoModal('driver')}
                    className="tp-hover-btn inline-flex items-center gap-2 rounded-full bg-[#0B2239] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#133556]"
                  >
                    <span>{isAm ? 'ተጨማሪ እወቅ' : 'Learn More'}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#F59E0B]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. OUR PARTNERS (One slim row with dividers) */}
      <section
        ref={partnersReveal.ref}
        id="partners"
        className={`scroll-mt-16 tp-reveal mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8 lg:py-24 ${partnersReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
          }`}
      >
        <SectionHeading
          titleEn={isAm ? 'የእኛ አጋሮች' : 'Our Partners'}
          subtitleAm={isAm ? 'Our Partners' : 'የእኛ አጋሮች'}
        />

        <div className="tp-hover-card mt-12 rounded-2xl bg-white px-4 py-5 shadow-sm sm:px-8">
          <div className="grid grid-cols-2 gap-5 sm:gap-6 lg:grid-cols-4 items-center lg:gap-4">
            <div
              style={{ transitionDelay: partnersReveal.visible ? '0ms' : '0ms' }}
              className={`tp-reveal flex items-center justify-center gap-2 px-2 py-2 ${partnersReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
                }`}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0369A1] text-white shrink-0">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <span className="font-display text-base sm:text-lg font-extrabold text-[#0B2239]">
                Addis<span className="text-[#0369A1]">Pay</span>
              </span>
            </div>

            <div
              style={{ transitionDelay: partnersReveal.visible ? '100ms' : '0ms' }}
              className={`tp-reveal flex items-center justify-center px-2 py-2 ${partnersReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
                }`}
            >
              <img
                src={ASSETS.enqopaLogo}
                alt="Enqopa Technologies PLC"
                className="h-7 sm:h-8 max-w-[140px] w-auto object-contain"
                loading="lazy"
              />
            </div>

            <div
              style={{ transitionDelay: partnersReveal.visible ? '200ms' : '0ms' }}
              className={`tp-reveal flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 px-2 py-2 text-center sm:text-left ${partnersReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
                }`}
            >
              <Landmark className="h-5 w-5 shrink-0 text-[#0B2239]" />
              <div className="leading-tight min-w-0">
                <div className="font-display text-xs sm:text-sm font-bold text-[#0B2239]">
                  {isAm ? 'የባህር ዳር ትራንስፖርት' : 'Bahir Dar Transport'}
                </div>
                <div className="text-[11px] font-medium text-slate-500">
                  {isAm ? 'ባለድርሻ አካላት (በቅርቡ)' : 'Stakeholders (Coming Soon)'}
                </div>
              </div>
            </div>

            <div
              style={{ transitionDelay: partnersReveal.visible ? '300ms' : '0ms' }}
              className={`tp-reveal flex items-center justify-center px-2 py-2 ${partnersReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
                }`}
            >
              <span className="font-display text-xs sm:text-sm font-bold text-[#0B2239]">
                {isAm ? 'እና ሌሎችም...' : 'and more...'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 7. COMPACT BOTTOM ROW: FAQ + CONTACT US */}
      <section
        ref={bottomReveal.ref}
        className={`tp-reveal mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8 lg:py-24 ${bottomReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
          }`}
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
          {/* Compact FAQ Card */}
          <div
            id="faq"
            style={{ transitionDelay: bottomReveal.visible ? '0ms' : '0ms' }}
            className={`scroll-mt-16 tp-reveal lg:col-span-5 flex ${bottomReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
              }`}
          >
            <div className="tp-hover-card w-full rounded-2xl bg-white p-7 sm:p-8 shadow-sm flex items-center gap-5">
              <img
                src={ASSETS.badgeFaq}
                alt="Frequently Asked Questions"
                className="h-20 w-20 shrink-0 object-contain"
                loading="lazy"
              />
              <div className="min-w-0">
                <h2 className="font-display text-xl font-extrabold text-[#0B2239]">
                  {isAm ? 'ተደጋጋሚ ጥያቄዎች' : 'FAQ'}
                </h2>
                <p className="text-xs sm:text-sm font-bold text-[#0B2239]/80">
                  {isAm ? 'Frequently Asked Questions' : 'ተደጋጋሚ ጥያቄዎች'}
                </p>
                <p className="mt-2 text-xs text-slate-600 leading-[1.6]">
                  {isAm
                    ? 'ስለ TarifPay ተደጋጋሚ ጥያቄዎች መልስ ያግኙ።'
                    : 'Find answers to common questions about TarifPay.'}
                </p>
                <button
                  type="button"
                  onClick={() => setInfoModal('faq')}
                  className="tp-hover-btn mt-4 inline-flex items-center gap-2 rounded-full bg-[#0B2239] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#133556]"
                >
                  <span>{isAm ? 'ጥያቄዎችን ይመልከቱ' : 'View FAQ'}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#F59E0B]" />
                </button>
              </div>
            </div>
          </div>

          {/* Compact Contact Us Card */}
          <div
            id="contact"
            style={{ transitionDelay: bottomReveal.visible ? '100ms' : '0ms' }}
            className={`scroll-mt-16 tp-reveal lg:col-span-7 flex ${bottomReveal.visible ? 'tp-reveal-visible' : 'tp-reveal-hidden'
              }`}
          >
            <div className="tp-hover-card w-full relative overflow-hidden rounded-2xl bg-white shadow-sm grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-7 p-7 sm:p-8 flex flex-col justify-between z-10 bg-white">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-[#0B2239]">
                    {isAm ? 'ያግኙን' : 'Contact Us'}
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-[#0B2239]/80">
                    {isAm ? 'Contact Us' : 'ያግኙን'}
                  </p>

                  <div className="mt-4 space-y-2.5 text-xs sm:text-sm font-medium text-slate-700 leading-[1.6]">
                    <div className="flex items-center gap-2.5">
                      <MapPin className="h-4 w-4 shrink-0 text-[#0B2239]" />
                      <span>{isAm ? 'ባህር ዳር፣ ኢትዮጵያ' : 'Bahir Dar, Ethiopia'}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Building2 className="h-4 w-4 shrink-0 text-[#0B2239]" />
                      <span>Enqopa Technologies PLC</span>
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => setInfoModal('contact')}
                    className="tp-hover-btn inline-flex items-center gap-2 rounded-full bg-[#0B2239] px-5 py-2.5 text-xs font-bold text-white ring-2 ring-[#F59E0B]/70 hover:bg-[#133556]"
                  >
                    <span>{isAm ? 'አግኙን' : 'Get in Touch'}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#F59E0B]" />
                  </button>
                </div>
              </div>

              <div className="sm:col-span-5 relative min-h-[180px] overflow-hidden">
                <img
                  src={ASSETS.tanaBanner}
                  alt="Bahir Dar Lake Tana shoreline"
                  className="h-full w-full object-cover object-center"
                  loading="lazy"
                />
                <div
                  aria-hidden="true"
                  className="hidden sm:block pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-white via-white/75 to-transparent"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. DEEP NAVY FOOTER */}
      <footer className="bg-[#0B2239] text-white border-t border-white/10">
        <div className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 shrink-0">
                <img
                  src={ASSETS.icon}
                  alt="TarifPay"
                  className="h-7 w-auto object-contain"
                />
                <span className="font-display text-lg font-extrabold leading-none">
                  <span className="text-white">Tarif</span>
                  <span className="text-[#F59E0B]">Pay</span>
                </span>
              </div>
              <p className="text-xs italic text-slate-300 leading-[1.6]">
                {isAm ? 'ብልህ እና ጥሬ ገንዘብ-አልባ ከተማ በጋራ' : 'Together for a Smarter, Cashless City'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300">
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="hover:text-[#F59E0B] transition"
              >
                {isAm ? 'የግላዊነት ፖሊሲ' : 'Privacy Policy'}
              </button>
              <span className="text-white/25">|</span>
              <button
                type="button"
                onClick={onOpenTerms}
                className="hover:text-[#F59E0B] transition"
              >
                {isAm ? 'የአገልግሎት ውሎች' : 'Terms & Conditions'}
              </button>
              <span className="text-white/25">|</span>
              <button
                type="button"
                onClick={onOpenDeleteAccount}
                className="hover:text-[#F59E0B] transition"
              >
                {isAm ? 'መለያ መሰረዝ' : 'Delete Account'}
              </button>
            </div>

            <div className="text-xs text-slate-400 leading-[1.6]">
              &copy; 2026 TarifPay &middot; Enqopa Technologies PLC. {isAm ? 'መብቱ በህግ የተጠበቀ ነው።' : 'All rights reserved.'}
            </div>
          </div>
        </div>
      </footer>

      {/* COMPACT MODAL FOR FAQ / PASSENGERS / DRIVERS / CONTACT */}
      {infoModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2239]/65 p-4 backdrop-blur-xs"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white p-6 sm:p-8 text-[#0B2239] shadow-2xl max-h-[85vh] overflow-y-auto leading-[1.6]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
              <h3 className="font-display text-lg font-extrabold">
                {infoModal === 'faq' && (isAm ? 'ተደጋጋሚ ጥያቄዎች (FAQ)' : 'Frequently Asked Questions')}
                {infoModal === 'passenger' && (isAm ? 'ለተሳፋሪዎች መመሪያ' : 'For Passengers')}
                {infoModal === 'driver' && (isAm ? 'የTarifPay አሽከርካሪ መተግበሪያ' : 'TarifPay Driver App')}
                {infoModal === 'contact' && (isAm ? 'አግኙን — ባህር ዳር' : 'Contact TarifPay')}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B2239]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {infoModal === 'faq' && (
              <div className="mt-4 space-y-2.5">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={item.qEn}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs sm:text-sm font-bold text-[#0B2239]"
                      >
                        <span>{isAm ? item.qAm : item.qEn}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''
                            }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="border-t border-slate-200 bg-white px-4 py-3 text-xs leading-[1.6] text-slate-600">
                          {isAm ? item.aAm : item.aEn}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {infoModal === 'passenger' && (
              <div className="mt-4 space-y-4 text-sm text-slate-700 leading-[1.6]">
                <p>
                  {isAm
                    ? 'ተሳፋሪዎች ምንም መተግበሪያ ማውረድ አያስፈልጋቸውም። ከወንበሩ ጀርባ ያለውን QR በስልክዎ ካሜራ ይቃኙ ወይም ቀጥታ የአሽከርካሪ መለያውን ያስገቡ።'
                    : 'Passengers do not need to download any mobile app. Scan the vehicle seat-back QR code with your phone browser or enter the 6-digit Driver ID directly.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInfoModal(null);
                    onOpenApp();
                  }}
                  className="tp-hover-btn inline-flex items-center gap-2 rounded-full bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#0B2239]"
                >
                  <CarFront className="h-4 w-4" />
                  <span>{isAm ? 'ጉዞ ይቀላቀሉ / መተግበሪያ ክፈት' : 'Join a Ride / Open Passenger App'}</span>
                </button>
              </div>
            )}

            {infoModal === 'driver' && (
              <div className="mt-4 space-y-3 text-sm text-slate-700 leading-[1.6]">
                <p>
                  {isAm
                    ? 'የTarifPay አሽከርካሪ መተግበሪያ (Android) አሽከርካሪዎች ተሽከርካሪያቸውን (ባጃጅ፣ ላዳ፣ ታክሲ፣ ሜትር ታክሲ፣ ዶልፊን፣ አባዱላ ወይም አውቶብስ)፣ የመቀመጫ ብዛት እና ታሪፍ እንዲያዘጋጁና የራሳቸውን QR እንዲያወርዱ ያስችላል።'
                    : 'The TarifPay Driver App (Android) lets drivers configure their vehicle type (Bajaji, Lada, Taxi, Meter Taxi, Dolphin, Abadula, or Bus), seat count, and route fares, then download their printable seat-back QR sticker.'}
                </p>
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 border border-amber-200 leading-[1.6]">
                  {isAm
                    ? 'የአሽከርካሪ APK ማውረጃ አገናኝ በባህር ዳር የአሽከርካሪ ምዝገባ ቡድን በኩል ይሰጣል (ለተሳፋሪዎች ምንም መተግበሪያ ማውረድ አያስፈልግም)።'
                    : 'The Android Driver APK package is distributed during driver onboarding in Bahir Dar (no passenger app download is required).'}
                </p>
              </div>
            )}

            {infoModal === 'contact' && (
              <div className="mt-4 space-y-3 text-sm text-slate-700 leading-[1.6]">
                <p className="font-semibold text-[#0B2239]">
                  Enqopa Technologies PLC — Bahir Dar, Ethiopia
                </p>
                <p className="text-xs leading-[1.6] text-slate-600">
                  {isAm
                    ? 'TarifPay በEnqopa Technologies PLC በባህር ዳር ከተማ የተገነባ የዲጂታል ትራንስፖርት ክፍያ ስርዓት ነው። ለመለያ መሰረዝ ጥያቄ ከግርጌው "Delete Account" የሚለውን ይጠቀሙ።'
                    : 'TarifPay is developed in Bahir Dar, Ethiopia by Enqopa Technologies PLC. Public phone and email support channels will be listed here once finalized.'}
                </p>
                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInfoModal(null);
                      onOpenDeleteAccount();
                    }}
                    className="tp-hover-btn rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold text-[#0B2239] hover:bg-slate-50"
                  >
                    Delete Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setInfoModal('faq')}
                    className="tp-hover-btn rounded-full bg-[#0B2239] px-4 py-2 text-xs font-bold text-white hover:bg-[#133556]"
                  >
                    View FAQ
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default LandingPage;
