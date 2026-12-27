import type { Lang } from '../types';

export interface EthiopianDateParts {
  year: number;
  month: number; // 1..13
  day: number;   // 1..30 (or 1..5/6 for Pagume)
}

export const ETHIOPIAN_MONTHS: Array<{ en: string; am: string }> = [
  { en: 'Meskerem', am: 'መስከረም' },
  { en: 'Tikimt', am: 'ጥቅምት' },
  { en: 'Hidar', am: 'ኅዳር' },
  { en: 'Tahsas', am: 'ታኅሣሥ' },
  { en: 'Tir', am: 'ጥር' },
  { en: 'Yekatit', am: 'የካቲት' },
  { en: 'Megabit', am: 'መጋቢት' },
  { en: 'Miazia', am: 'ሚያዝያ' },
  { en: 'Ginbot', am: 'ግንቦት' },
  { en: 'Sene', am: 'ሰኔ' },
  { en: 'Hamle', am: 'ሐምሌ' },
  { en: 'Nehase', am: 'ነሐሴ' },
  { en: 'Pagume', am: 'ጳጉሜ' },
];

export const ETHIOPIAN_WEEKDAYS: Array<{ en: string; am: string }> = [
  { en: 'Su', am: 'እሑ' },
  { en: 'Mo', am: 'ሰኞ' },
  { en: 'Tu', am: 'ማክ' },
  { en: 'We', am: 'ረቡ' },
  { en: 'Th', am: 'ሐሙ' },
  { en: 'Fr', am: 'ዓር' },
  { en: 'Sa', am: 'ቅዳ' },
];

const ETHIOPIC_EPOCH = 1724221; // JDN of 1 Meskerem 1 E.C.
const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;

export function isEthiopianLeapYear(year: number): boolean {
  return ((year % 4) + 4) % 4 === 3;
}

export function getEthiopianMonthDays(year: number, month: number): number {
  if (month === 13) {
    return isEthiopianLeapYear(year) ? 6 : 5;
  }
  return 30;
}

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const f =
    jdn +
    1401 +
    Math.floor((Math.floor((4 * jdn + 274277) / 146097) * 3) / 4) -
    38;
  const e = 4 * f + 3;
  const g = Math.floor((e % 1461) / 4);
  const h = 5 * g + 2;
  const day = Math.floor((h % 153) / 5) + 1;
  const month = ((Math.floor(h / 153) + 2) % 12) + 1;
  const year =
    Math.floor(e / 1461) - 4716 + Math.floor((12 + 2 - month) / 12);
  return { year, month, day };
}

export function ethiopianToJdn(year: number, month: number, day: number): number {
  return (
    ETHIOPIC_EPOCH +
    365 * (year - 1) +
    Math.floor(year / 4) +
    30 * (month - 1) +
    (day - 1)
  );
}

export function jdnToEthiopian(jdn: number): EthiopianDateParts {
  const diff = jdn - ETHIOPIC_EPOCH;
  const cycle = Math.floor(diff / 1461);
  const rem = ((diff % 1461) + 1461) % 1461;

  let yearOffset: number;
  let dayOfYear: number;
  if (rem < 365) {
    yearOffset = 1;
    dayOfYear = rem;
  } else if (rem < 730) {
    yearOffset = 2;
    dayOfYear = rem - 365;
  } else if (rem < 1096) {
    yearOffset = 3;
    dayOfYear = rem - 730;
  } else {
    yearOffset = 4;
    dayOfYear = rem - 1096;
  }

  return {
    year: 4 * cycle + yearOffset,
    month: Math.floor(dayOfYear / 30) + 1,
    day: (dayOfYear % 30) + 1,
  };
}

export function gregorianYmdToEthiopian(ymd: string): EthiopianDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const gy = Number(match[1]);
  const gm = Number(match[2]);
  const gd = Number(match[3]);
  if (!gy || gm < 1 || gm > 12 || gd < 1 || gd > 31) return null;
  return jdnToEthiopian(gregorianToJdn(gy, gm, gd));
}

export function ethiopianToGregorianYmd(
  year: number,
  month: number,
  day: number,
): string {
  const g = jdnToGregorian(ethiopianToJdn(year, month, day));
  const mm = String(g.month).padStart(2, '0');
  const dd = String(g.day).padStart(2, '0');
  return `${g.year}-${mm}-${dd}`;
}

export function getEthiopianWeekdayIndex(
  year: number,
  month: number,
  day: number,
): number {
  return (ethiopianToJdn(year, month, day) + 1) % 7; // 0 = Sunday .. 6 = Saturday
}

export function getEthiopianMonthName(month: number, lang: Lang = 'en'): string {
  const entry = ETHIOPIAN_MONTHS[month - 1];
  if (!entry) return '';
  return lang === 'am' ? entry.am : entry.en;
}

export function formatEthiopianDate(
  parts: EthiopianDateParts,
  lang: Lang = 'en',
): string {
  const monthName = getEthiopianMonthName(parts.month, lang);
  return `${monthName} ${parts.day}, ${parts.year}`;
}

export function formatEthiopianDateYmd(
  gregorianYmd: string,
  lang: Lang = 'en',
): string {
  const eth = gregorianYmdToEthiopian(gregorianYmd);
  if (!eth) return gregorianYmd;
  return formatEthiopianDate(eth, lang);
}

export function formatEthiopianShortYmd(
  gregorianYmd: string,
  lang: Lang = 'en',
): string {
  const eth = gregorianYmdToEthiopian(gregorianYmd);
  if (!eth) return gregorianYmd.slice(5);
  const monthName = getEthiopianMonthName(eth.month, lang);
  const shortMonth = lang === 'am' ? monthName.slice(0, 2) : monthName.slice(0, 3);
  return `${shortMonth} ${eth.day}`;
}

export function getAddisDateYmd(timestampMs = Date.now()): string {
  return new Date(timestampMs + ADDIS_OFFSET_MS).toISOString().slice(0, 10);
}

export function getAddisDateTimeLocal(timestampMs = Date.now()): string {
  return new Date(timestampMs + ADDIS_OFFSET_MS).toISOString().slice(0, 16);
}

export function isoToAddisDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return getAddisDateTimeLocal();
  return new Date(d.getTime() + ADDIS_OFFSET_MS).toISOString().slice(0, 16);
}

export function addisDateTimeLocalToIso(localVal: string): string {
  const normalized = localVal.length === 16 ? `${localVal}:00+03:00` : `${localVal}+03:00`;
  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  return new Date().toISOString();
}

export function formatEthiopianDateTime(iso: string, lang: Lang = 'en'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const addis = new Date(d.getTime() + ADDIS_OFFSET_MS);
  const ymd = addis.toISOString().slice(0, 10);
  const time = addis.toISOString().slice(11, 16);
  const eth = gregorianYmdToEthiopian(ymd);
  if (!eth) return `${ymd} ${time}`;
  return `${formatEthiopianDate(eth, lang)} · ${time}`;
}

export function getTodayEthiopian(): EthiopianDateParts & { gregorianYmd: string } {
  const addis = new Date(Date.now() + ADDIS_OFFSET_MS);
  const gregorianYmd = addis.toISOString().slice(0, 10);
  const eth = gregorianYmdToEthiopian(gregorianYmd) ?? {
    year: 2019,
    month: 1,
    day: 1,
  };
  return { ...eth, gregorianYmd };
}
