import {
  ArrowRight,
  BarChart3,
  Car,
  ChevronDown,
  Gift,
  Languages,
  Lock,
  LogOut,
  Percent,
  Route,
  Smartphone,
  Star,
  User,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { formatEtb, tr } from '../../lib/api';
import type { Lang, PassengerProfile, TravelRecord } from '../../types';

export function PassengerProfilePage({
  lang,
  passenger,
  travels,
  onUpdateName,
  onChangeLang,
  onOpenCoins,
  onOpenHistory,
  onLogout,
}: {
  lang: Lang;
  passenger: PassengerProfile;
  travels: TravelRecord[];
  onUpdateName: (name: string) => Promise<void>;
  onChangeLang: (lang: Lang) => void;
  onOpenCoins: () => void;
  onOpenHistory: () => void;
  onLogout: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(passenger.fullName);
  const avgCost =
    passenger.totalTrips > 0 ? passenger.totalSpent / passenger.totalTrips : 0;

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-300 bg-slate-50 text-slate-400">
            <User className="h-8 w-8" />
          </div>
          <div className="flex-1">
            <div className="text-lg font-bold text-slate-900">
              {passenger.fullName}
            </div>
            {passenger.phone && (
              <div className="text-xs font-medium text-slate-500">
                +251{passenger.phone}
              </div>
            )}
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="mt-1.5 inline-flex items-center gap-1 rounded-xl bg-[#FDB82B] px-3 py-1.5 text-xs font-bold text-[#2B1D00]"
            >
              {tr(lang, 'Edit Profile')} <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {editing && (
          <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                if (nameInput.trim().length >= 2) {
                  await onUpdateName(nameInput.trim());
                  setEditing(false);
                }
              }}
              className="rounded-xl bg-[#22B455] px-4 py-2 text-xs font-bold text-white"
            >
              {tr(lang, 'Save')}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenCoins}
        className="flex w-full items-center justify-between rounded-2xl bg-[#0F172A] p-4 text-left text-white shadow-sm"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FDB82B] text-white">
            <Star className="h-5 w-5 fill-white" />
          </div>
          <div>
            <div className="text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              TARIFPAY COIN
            </div>
            <div className="text-lg font-extrabold">
              {passenger.coinsBalance} TarifPay coin
            </div>
            <div className="text-xs text-slate-400">
              +10 TarifPay coin every payment
            </div>
          </div>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
          <ArrowRight className="h-4 w-4 text-amber-300" />
        </span>
      </button>

      <div>
        <h3 className="mb-2 text-base font-bold text-slate-900">
          {tr(lang, 'Travel Summary')}
        </h3>
        <div className="grid grid-cols-3 gap-2.5">
          <SummaryCard
            icon={BarChart3}
            label={tr(lang, 'Total Trips')}
            value={String(passenger.totalTrips)}
          />
          <SummaryCard
            icon={Route}
            label={tr(lang, 'Total Spent')}
            value={`${formatEtb(passenger.totalSpent)} ETB`}
          />
          <SummaryCard
            icon={BarChart3}
            label={tr(lang, 'Avg. Cost')}
            value={`${avgCost.toFixed(1)} Birr`}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          {tr(lang, 'Recent Travels')}
        </h3>
        {travels.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            {tr(lang, 'No travel history yet.')}
          </p>
        ) : (
          <div className="mt-2 divide-y divide-slate-100">
            {travels.slice(0, 3).map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-semibold text-slate-800">
                    {t.driver.fullName}
                    {t.seatNumber ? ` · Seat ${t.seatNumber}` : ''}
                  </div>
                  <div className="text-xs text-slate-400">
                    {t.route ? `${t.route.fromName} → ${t.route.toName}` : t.driver.carModel}
                  </div>
                </div>
                <span className="font-bold text-emerald-600">
                  {formatEtb(t.amount)} ETB
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Profile Settings — Language Selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#D99B00]">
              <Languages className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {tr(lang, 'Settings')}
              </div>
              <div className="text-xs text-slate-500">
                {tr(lang, 'App Language')}
              </div>
            </div>
          </div>

          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => onChangeLang('am')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                lang === 'am'
                  ? 'bg-[#FDB82B] text-[#2B1D00] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              አማርኛ
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                lang === 'en'
                  ? 'bg-[#FDB82B] text-[#2B1D00] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3 pt-1">
        <button
          type="button"
          onClick={onOpenHistory}
          className="rounded-full border border-[#FDB82B] bg-white px-6 py-2.5 text-sm font-bold text-amber-800 shadow-xs"
        >
          {tr(lang, 'View Full History')}
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{tr(lang, 'Logout')}</span>
        </button>
      </div>
    </div>
  );
}

export function TravelHistoryPage({
  lang,
  passenger,
  travels,
}: {
  lang: Lang;
  passenger: PassengerProfile;
  travels: TravelRecord[];
}) {
  const avgCost =
    passenger.totalTrips > 0 ? passenger.totalSpent / passenger.totalTrips : 0;

  return (
    <div className="space-y-4 p-4">
      <div className="grid grid-cols-3 gap-2.5">
        <SummaryCard
          icon={BarChart3}
          label={tr(lang, 'Total Trips')}
          value={String(passenger.totalTrips)}
        />
        <SummaryCard
          icon={Route}
          label={tr(lang, 'Total Spent')}
          value={`${formatEtb(passenger.totalSpent)} ETB`}
        />
        <SummaryCard
          icon={BarChart3}
          label={tr(lang, 'Avg. Cost')}
          value={`${avgCost.toFixed(1)} ETB`}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          {tr(lang, 'Recent Travels')}
        </h3>
        {travels.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            No travels recorded yet.
          </p>
        ) : (
          <div className="mt-2 divide-y divide-slate-100">
            {travels.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">
                    {t.driver.fullName} ({t.driver.plateNumber})
                  </div>
                  <div className="text-xs text-slate-500">
                    {t.route ? `${t.route.fromName} → ${t.route.toName}` : t.driver.carModel}
                    {t.seatNumber ? ` · Seat ${t.seatNumber}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    {formatEtb(t.amount)} ETB
                  </div>
                  <div className="text-[11px] font-bold text-amber-600">
                    +{t.coinsEarned} coin
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function TarifPayCoinPage({
  lang,
  passenger,
  travels,
}: {
  lang: Lang;
  passenger: PassengerProfile;
  travels: TravelRecord[];
}) {
  const perks = [
    {
      icon: Percent,
      bg: 'bg-emerald-500',
      title: 'Fare discounts',
      desc: 'Use TarifPay coin to pay part of your fare.',
    },
    {
      icon: Car,
      bg: 'bg-[#FDB82B]',
      title: 'Free rides',
      desc: 'Swap your TarifPay coin for a free trip.',
    },
    {
      icon: Smartphone,
      bg: 'bg-sky-500',
      title: 'Airtime & data',
      desc: 'Turn TarifPay coin into mobile airtime.',
    },
    {
      icon: Gift,
      bg: 'bg-rose-500',
      title: 'Partner offers',
      desc: 'Exclusive deals from TarifPay partners.',
    },
  ];

  return (
    <div className="space-y-4 p-4">
      <div className="rounded-3xl bg-[#0F172A] p-5 text-white shadow-md">
        <div className="text-xs font-bold tracking-widest text-amber-300 uppercase">
          TARIFPAY COIN
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FDB82B]">
            <Star className="h-6 w-6 fill-white text-white" />
          </div>
          <span className="text-4xl font-extrabold">{passenger.coinsBalance}</span>
          <span className="text-sm text-slate-300">TarifPay coin</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-amber-200">
            +10 TarifPay coin every payment
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-slate-300">
            Lifetime earned: {passenger.lifetimeCoins}
          </span>
        </div>
      </div>

      <div>
        <h3 className="text-base font-bold text-slate-900">
          {tr(lang, 'Ways to use your TarifPay coin')}
        </h3>
        <p className="text-xs text-slate-500">
          Keep collecting — redeeming is coming soon.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {perks.map(({ icon: Icon, bg, title, desc }) => (
            <div
              key={title}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div>
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl text-white ${bg}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-3 text-sm font-bold text-slate-900">{title}</div>
                <p className="mt-1 text-xs text-slate-500">{desc}</p>
              </div>
              <div className="mt-3 inline-flex w-fit items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500">
                <Lock className="h-3 w-3" /> COMING SOON
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          {tr(lang, 'How to earn')}
        </h3>
        <div className="mt-3 space-y-3 text-sm">
          <EarnRow
            icon={Car}
            title="Ride with TarifPay"
            desc="Join any TarifPay taxi with the driver code or QR."
          />
          <EarnRow
            icon={Wallet}
            title="Pay your fare in the app"
            desc="Pay with AddisPay — every successful payment counts."
          />
          <EarnRow
            icon={Star}
            title="Collect TarifPay coin"
            desc="Get 10 TarifPay coin for every payment, instantly."
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          {tr(lang, 'Activity')}
        </h3>
        {travels.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FDB82B] text-white">
              <Star className="h-6 w-6 fill-white" />
            </div>
            <div className="mt-3 font-bold text-slate-800">No TarifPay coin yet</div>
            <p className="mt-1 text-xs text-slate-500">
              Pay your next fare in the app to earn 10 TarifPay coin.
            </p>
          </div>
        ) : (
          <div className="mt-2 divide-y divide-slate-100">
            {travels.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="font-medium text-slate-800">
                  Fare · {t.driver.fullName}
                </span>
                <span className="font-bold text-amber-600">
                  +{t.coinsEarned} coin
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BarChart3;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs">
      <Icon className="mx-auto h-5 w-5 text-[#FDB82B]" />
      <div className="mt-1.5 text-[11px] font-semibold text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-extrabold text-slate-900">{value}</div>
    </div>
  );
}

function EarnRow({
  icon: Icon,
  title,
  desc,
}: {
  icon: typeof Car;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-[#FDB82B]">
        <Icon className="h-4.5 w-4.5" />
      </div>
      <div>
        <div className="font-bold text-slate-900">{title}</div>
        <div className="text-xs text-slate-500">{desc}</div>
      </div>
    </div>
  );
}
