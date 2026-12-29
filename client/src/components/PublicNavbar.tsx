import { Download, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { Lang } from '../types';

export type PublicNavId =
  | 'hero'
  | 'how-it-works'
  | 'drivers-passengers'
  | 'rewards'
  | 'partners'
  | 'contact';

interface PublicNavbarProps {
  lang: Lang;
  activeId: PublicNavId;
  onToggleLang: () => void;
  onSelectNav: (id: PublicNavId | 'download') => void;
}

const ICON_SRC = `${import.meta.env.BASE_URL}tarifpay_icon.png`;

export function PublicNavbar({
  lang,
  activeId,
  onToggleLang,
  onSelectNav,
}: PublicNavbarProps) {
  const isAm = lang === 'am';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: PublicNavId; label: string }> = [
    { id: 'hero', label: isAm ? 'መነሻ' : 'Home' },
    { id: 'how-it-works', label: isAm ? 'አሰራሩ' : 'How It Works' },
    {
      id: 'drivers-passengers',
      label: isAm ? 'ተሳፋሪዎችና አሽከርካሪዎች' : 'Passengers & Drivers',
    },
    { id: 'rewards', label: isAm ? 'ሽልማቶች' : 'Rewards' },
    { id: 'partners', label: isAm ? 'አጋሮች' : 'Partners' },
    { id: 'contact', label: isAm ? 'አግኙን' : 'Contact' },
  ];

  const handleSelect = (id: PublicNavId | 'download') => {
    setMobileMenuOpen(false);
    onSelectNav(id);
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-[#0B2239]">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => handleSelect('hero')}
          className="flex items-center gap-2 shrink-0 text-left focus:outline-none"
        >
          <img
            src={ICON_SRC}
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
              onClick={() => handleSelect(item.id)}
              className={
                activeId === item.id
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
            className="tp-hover-btn inline-flex min-w-[46px] items-center justify-center rounded-full border border-[#F59E0B]/70 bg-white/10 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-[#F59E0B] transition hover:bg-[#F59E0B] hover:text-[#0B2239]"
          >
            {isAm ? 'አማ' : 'EN'}
          </button>

          <button
            type="button"
            onClick={() => handleSelect('download')}
            className="tp-hover-btn hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-1.5 text-xs font-bold text-[#0B2239] shadow-md transition hover:bg-[#fbbf24] sm:text-sm"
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
                onClick={() => handleSelect(item.id)}
                className={
                  activeId === item.id
                    ? 'w-full rounded-lg bg-[#F59E0B] px-3 py-2 text-left text-sm font-bold text-[#0B2239]'
                    : 'w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-white/90 hover:bg-white/10'
                }
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleSelect('download')}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-sm font-bold text-[#0B2239]"
            >
              <Download className="h-4 w-4" />
              <span>{isAm ? 'መተግበሪያ አውርድ' : 'Download App'}</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
