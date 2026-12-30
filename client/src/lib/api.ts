import type { Lang, OrderVerificationResponse } from '../types';
import { formatEthiopianDateTime } from './ethiopianCalendar';

const PASSENGER_TOKEN_KEY = 'tarifpay_passenger_token';
const LEGACY_MINIAPP_TOKEN_KEY = 'tarifpay_miniapp_token';
const ADMIN_TOKEN_KEY = 'tarifpay_admin_token';
const PENDING_ORDER_KEY = 'tarifpay_miniapp_pending_order';
const DEFAULT_TIMEOUT_MS = 30000;

const DEFAULT_API_URL = 'https://tarifpay.onrender.com/api/v1';

export const LOGO_SRC = `${import.meta.env.BASE_URL}tarifpay_logo.png`;

const memoryStorage = new Map<string, string>();

/**
 * WebView-safe storage wrapper: falls back gracefully from localStorage to
 * sessionStorage to an in-memory map if Android WebView restricts DOM storage.
 */
export function safeStorageGet(key: string): string | null {
  try {
    const val = window.localStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // Restricted WebView private mode or blocked third-party storage
  }
  try {
    const val = window.sessionStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // Ignore
  }
  return memoryStorage.get(key) ?? null;
}

export function safeStorageSet(key: string, value: string): void {
  memoryStorage.set(key, value);
  try {
    window.localStorage.setItem(key, value);
    return;
  } catch {
    // Fallback to sessionStorage
  }
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Kept in memoryStorage for active WebView lifecycle
  }
}

export function safeStorageRemove(key: string): void {
  memoryStorage.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

function isLocalhostHostname(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function normalizeSecureApiUrl(candidate: string): string {
  const clean = candidate.trim().replace(/\/+$/, '');
  if (!clean) return DEFAULT_API_URL;
  if (clean.startsWith('/')) return clean;
  let normalized = clean;
  if (normalized.startsWith('http://') && !isLocalhostHostname(normalized)) {
    normalized = normalized.replace(/^http:\/\//i, 'https://');
  }
  if (
    import.meta.env.PROD &&
    normalized.startsWith('http://') &&
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:'
  ) {
    return DEFAULT_API_URL;
  }
  // Ensure direct backend host URLs include the `/api/v1` base prefix
  try {
    const parsed = new URL(normalized);
    if (parsed.pathname === '' || parsed.pathname === '/') {
      normalized = `${parsed.origin}/api/v1`;
    }
  } catch {
    // Keep as-is
  }
  return normalized;
}

export function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  const candidate = (envUrl && envUrl.trim()) || DEFAULT_API_URL;

  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return DEFAULT_API_URL;
  }

  // In production web hosting (e.g. Vercel), route Render API calls through the
  // same-origin `/api/v1` proxy in `vercel.json` to prevent CORS preflight errors.
  if (
    import.meta.env.PROD &&
    typeof window !== 'undefined' &&
    !isLocalhostHostname(window.location.origin) &&
    (candidate.startsWith('/') || /tarifpay\.onrender\.com/i.test(candidate))
  ) {
    return '/api/v1';
  }

  return normalizeSecureApiUrl(candidate);
}

export function getPassengerToken(): string | null {
  return (
    safeStorageGet(PASSENGER_TOKEN_KEY) ?? safeStorageGet(LEGACY_MINIAPP_TOKEN_KEY)
  );
}

export function setPassengerToken(token: string | null): void {
  if (token) {
    safeStorageSet(PASSENGER_TOKEN_KEY, token);
    safeStorageRemove(LEGACY_MINIAPP_TOKEN_KEY);
  } else {
    safeStorageRemove(PASSENGER_TOKEN_KEY);
    safeStorageRemove(LEGACY_MINIAPP_TOKEN_KEY);
  }
}

export function getAdminToken(): string | null {
  return safeStorageGet(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null): void {
  if (token) {
    safeStorageSet(ADMIN_TOKEN_KEY, token);
  } else {
    safeStorageRemove(ADMIN_TOKEN_KEY);
  }
}

export interface PendingOrderSnapshot {
  merchOrderId: string;
  driverCode: string;
  amount: number;
  seatNumber: number | null;
  createdAt: number;
}

export function savePendingOrder(order: PendingOrderSnapshot | null): void {
  if (!order) {
    safeStorageRemove(PENDING_ORDER_KEY);
    return;
  }
  safeStorageSet(PENDING_ORDER_KEY, JSON.stringify(order));
}

export function getPendingOrder(): PendingOrderSnapshot | null {
  const raw = safeStorageGet(PENDING_ORDER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingOrderSnapshot;
    if (!parsed.merchOrderId || Date.now() - parsed.createdAt > 20 * 60 * 1000) {
      safeStorageRemove(PENDING_ORDER_KEY);
      return null;
    }
    return parsed;
  } catch {
    safeStorageRemove(PENDING_ORDER_KEY);
    return null;
  }
}

/**
 * Masks sensitive fields before writing any diagnostic log.
 */
export function safeLog(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta?: Record<string, unknown>,
): void {
  const sanitized: Record<string, unknown> = {};
  if (meta) {
    for (const [k, v] of Object.entries(meta)) {
      if (
        /token|secret|pin|auth|rawrequest|sign|phone|password/i.test(k)
      ) {
        sanitized[k] = '[REDACTED]';
      } else {
        sanitized[k] = v;
      }
    }
  }
  if (import.meta.env.DEV || level === 'error') {
    console[level](`[TarifPay] ${event}`, sanitized);
  }
}

async function coreApiRequest<T>(
  path: string,
  token: string | null,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('No internet connection. Check mobile data and try again.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutMs = init.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers,
      signal: init.signal ?? controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        (data as { error?: string }).error || `Request failed (${res.status})`,
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Network timeout. Connection is slow — please retry.');
    }
    if (err instanceof TypeError) {
      throw new Error('Unable to reach TarifPay server. Please check connection.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  return coreApiRequest<T>(path, getPassengerToken(), init);
}

export async function adminApiRequest<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  return coreApiRequest<T>(path, getAdminToken(), init);
}

export type ApiScope = 'public' | 'passenger' | 'admin';

export async function scopedApiRequest<T>(
  path: string,
  scope: ApiScope,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const token =
    scope === 'admin'
      ? getAdminToken()
      : scope === 'passenger'
        ? getPassengerToken()
        : null;
  return coreApiRequest<T>(path, token, init);
}

export async function verifyPaymentOrder(
  merchOrderId: string,
): Promise<OrderVerificationResponse> {
  return apiRequest<OrderVerificationResponse>(
    `/addispay/orders/${encodeURIComponent(merchOrderId)}`,
  );
}

export async function pollPaymentOrderUntilSettled(
  merchOrderId: string,
  attempts = 6,
  intervalMs = 2000,
): Promise<OrderVerificationResponse> {
  let last: OrderVerificationResponse = await verifyPaymentOrder(merchOrderId);
  for (let i = 1; i < attempts && last.status === 'PENDING'; i++) {
    await new Promise((resolve) => window.setTimeout(resolve, intervalMs));
    last = await verifyPaymentOrder(merchOrderId);
  }
  return last;
}

export function formatEtb(value: number): string {
  return Number(value || 0).toLocaleString('en', {
    maximumFractionDigits: 2,
  });
}

export function formatAddisDate(iso: string, lang?: Lang): string {
  const resolvedLang: Lang =
    lang ?? (safeStorageGet('tarifpay_lang') === 'am' ? 'am' : 'en');
  return formatEthiopianDateTime(iso, resolvedLang);
}

export function spaceCode(code: string): string {
  const clean = code.replace(/\D/g, '');
  return clean.replace(/(.{2})(?=.)/g, '$1 ');
}

const AM_STRINGS: Record<string, string> = {
  // Navigation & Landing
  'Why TarifPay': 'ለምን TarifPay',
  Features: 'ባህሪያት',
  'How it works': 'እንዴት ይሰራል',
  'Drivers & riders': 'አሽከርካሪዎችና ተሳፋሪዎች',
  'Drivers & passengers': 'አሽከርካሪዎችና ተሳፋሪዎች',
  'Bahir Dar & beyond': 'ባህር ዳርና ሌሎች ከተሞች',
  'Rollout plan': 'የትግበራ እቅድ',
  Partners: 'አጋሮች',
  'Start riding': 'ጉዞ ይጀምሩ',
  Download: 'አውርድ',
  'Open app': 'መተግበሪያ ክፈት',
  'Built for AddisPay & everyday rides': 'ለAddisPay እና ለዕለታዊ ጉዞ የተሰራ',
  'Pay fares.': 'ክፍያ ይክፈሉ።',
  'Pick seats.': 'መቀመጫ ይምረጡ።',
  'Ride simple.': 'በቀላሉ ይጓዙ።',
  'Get started': 'ይጀምሩ',
  'See features': 'ባህሪያትን ይመልከቱ',
  'Go to Home Page': 'ወደ መነሻ ገጽ ይመለሱ',
  // Passenger Login (OTP Auth)
  'Log In': 'ግባ',
  'Full Name': 'ሙሉ ስም',
  'Phone Number': 'ስልክ ቁጥር',
  'Send OTP': 'OTP ላክ',
  'Sending OTP...': 'OTP በመላክ ላይ...',
  'Enter 6-digit verification code': 'ባለ 6 አሃዝ የማረጋገጫ ኮድ ያስገቡ',
  'Verify & Continue': 'አረጋግጥና ቀጥል',
  'Verifying...': 'በማረጋገጥ ላይ...',
  'Resend OTP': 'OTP እንደገና ላክ',
  'Change phone number': 'ስልክ ቁጥር ቀይር',
  // Mini App
  'Join a Taxi': 'ታክሲ ይቀላቀሉ',
  'Join Taxi': 'ታክሲ ይቀላቀሉ',
  'Connecting...': 'በመገናኘት ላይ...',
  'Connecting to driver': 'ከአሽከርካሪ ጋር በመገናኘት ላይ',
  'Loading live seat map...': 'የመቀመጫ ካርታ በመጫን ላይ...',
  'Could not load driver': 'አሽከርካሪውን መጫን አልተቻለም',
  'Enter a different Driver ID': 'ሌላ የአሽከርካሪ መለያ ያስገቡ',
  'Ride with TarifPay': 'በTarifPay ይጓዙ',
  'Enter the driver ID on the sticker or scan their QR code':
    'በተለጣፊው ላይ ያለውን የአሽከርካሪ መለያ ያስገቡ ወይም QR ይቃኙ',
  'Driver ID (e.g. 380058 or TP-380058)':
    'የአሽከርካሪ መለያ (ለምሳሌ 380058)',
  'Scan QR Sticker': 'QR ተለጣፊ ይቃኙ',
  Profile: 'መገለጫ',
  'Leave Trip': 'ጉዞ ውጣ',
  'Driver ID': 'የአሽከርካሪ መለያ',
  'Tap here to pay': 'ለመክፈል እዚህ ጠቅ ያድርጉ',
  'Pay Fare': 'ክፍያ ይፈጽሙ',
  'Plays out loud on the driver’s phone': 'በሽፌሩ ስልክ ላይ በድምፅ ይሰማል',
  'Passenger Profile': 'የተሳፋሪ መገለጫ',
  'My Entries': 'ዕጣዎቼ',
  Dashboard: 'ዳሽቦርድ',
  Logout: 'ይውጡ',
  'Travel History': 'የጉዞ ታሪክ',
  'Edit Profile': 'መገለጫ አስተካክል',
  Settings: 'ቅንብሮች',
  'App Language': 'የመተግበሪያ ቋንቋ',
  Save: 'አስቀምጥ',
  'Travel Summary': 'የጉዞ ማጠቃለያ',
  'Total Trips': 'ጠቅላላ ጉዞዎች',
  'Total Spent': 'ጠቅላላ ወጪ',
  'Avg. Cost': 'አማካይ ዋጋ',
  'Recent Travels': 'የቅርብ ጊዜ ጉዞዎች',
  'No travel history yet.': 'ገና የጉዞ ታሪክ የለም።',
  'View Full History': 'ሙሉ ታሪክ ይመልከቱ',
  Activity: 'እንቅስቃሴ',
  'Active Campaign': 'ንቁ ዘመቻ',
  'Valid Entries': 'ትክክለኛ ዕጣዎች',
  'Closing Date': 'የመዝጊያ ቀን',
  'Past Campaign Entries': 'ያለፉ የዘመቻ ዕጣዎች',
  Seat: 'መቀመጫ',
  AMOUNT: 'መጠን',
  PAY: 'ልክፈል',
  'Mid-Route Stop (Optional)': 'መካከለኛ ማቆሚያ (አማራጭ)',
  'Full route': 'ሙሉ መስመር',
  'Processing...': 'በማስኬድ ላይ...',
  'Verifying payment...': 'ክፍያ በማረጋገጥ ላይ...',
  'Select your seat below': 'ከታች መቀመጫዎን ይምረጡ',
  'Retry Connection': 'እንደገና ይሞክሩ',
};

export function tr(lang: Lang, key: string): string {
  if (lang === 'am' && AM_STRINGS[key]) {
    return AM_STRINGS[key];
  }
  return key;
}
