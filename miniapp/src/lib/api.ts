import type { Lang, OrderVerificationResponse } from '../types';

const TOKEN_KEY = 'tarifpay_miniapp_token';
const BASE_URL_KEY = 'tarifpay_miniapp_api_url';
const PENDING_ORDER_KEY = 'tarifpay_miniapp_pending_order';
const DEFAULT_TIMEOUT_MS = 15000;

export const DEFAULT_LOCAL_API = 'http://localhost:4000/api/v1';
export const DEFAULT_RENDER_API = 'https://tarifpay.onrender.com/api/v1';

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
  if (!clean) return DEFAULT_RENDER_API;
  // Enforce HTTPS in production builds or HTTPS-hosted origins
  if (clean.startsWith('http://') && !isLocalhostHostname(clean)) {
    return clean.replace(/^http:\/\//i, 'https://');
  }
  if (
    import.meta.env.PROD &&
    clean.startsWith('http://') &&
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:'
  ) {
    return DEFAULT_RENDER_API;
  }
  return clean;
}

export function getApiBaseUrl(): string {
  const saved = safeStorageGet(BASE_URL_KEY);
  if (saved && saved.trim()) {
    return normalizeSecureApiUrl(saved);
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return normalizeSecureApiUrl(
    (envUrl && envUrl.trim()) || DEFAULT_RENDER_API,
  );
}

export function setApiBaseUrl(url: string): void {
  safeStorageSet(BASE_URL_KEY, normalizeSecureApiUrl(url));
}

export function isApiSwitcherAllowed(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('debugApi') === '1';
}

export function getPassengerToken(): string | null {
  return safeStorageGet(TOKEN_KEY);
}

export function setPassengerToken(token: string | null): void {
  if (token) {
    safeStorageSet(TOKEN_KEY, token);
  } else {
    safeStorageRemove(TOKEN_KEY);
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
    // Expire pending snapshot after 20 minutes (Telebirr timeout_express is 15m)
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

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('No internet connection. Check mobile data and try again.');
  }

  const token = getPassengerToken();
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

export async function verifyPaymentOrder(
  merchOrderId: string,
): Promise<OrderVerificationResponse> {
  return apiRequest<OrderVerificationResponse>(
    `/telebirr/orders/${encodeURIComponent(merchOrderId)}`,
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

export function spaceCode(code: string): string {
  const clean = code.replace(/\D/g, '');
  return clean.replace(/(.{2})(?=.)/g, '$1 ');
}

const AM_STRINGS: Record<string, string> = {
  'Join a Taxi': 'ታክሲ ይቀላቀሉ',
  'Join Taxi': 'ታክሲ ይቀላቀሉ',
  'Connecting...': 'በመገናኘት ላይ...',
  'Ride with TarifPay': 'በTarifPay ይጓዙ',
  'Enter the driver ID on the sticker or scan their QR code':
    'በተለጣፊው ላይ ያለውን የአሽከርካሪ መለያ ያስገቡ ወይም QR ይቃኙ',
  'Driver ID (e.g. 380058 or LK-380058)':
    'የአሽከርካሪ መለያ (ለምሳሌ 380058)',
  'Scan Telebirr QR Sticker': 'የTelebirr QR ተለጣፊ ይቃኙ',
  Profile: 'መገለጫ',
  'Leave Trip': 'ጉዞ ውጣ',
  'Driver ID': 'የአሽከርካሪ መለያ',
  'Tap here to pay': 'ለመክፈል እዚህ ጠቅ ያድርጉ',
  'Pay Fare': 'ክፍያ ይፈጽሙ',
  'Plays out loud on the driver’s phone': 'በሽፌሩ ስልክ ላይ በድምፅ ይሰማል',
  'Passenger Profile': 'የተሳፋሪ መገለጫ',
  'TarifPay Coin': 'TarifPay ኮይን',
  Dashboard: 'ዳሽቦርድ',
  Logout: 'ይውጡ',
  'Travel History': 'የጉዞ ታሪክ',
  'Edit Profile': 'መገለጫ አስተካክል',
  Save: 'አስቀምጥ',
  'Travel Summary': 'የጉዞ ማጠቃለያ',
  'Total Trips': 'ጠቅላላ ጉዞዎች',
  'Total Spent': 'ጠቅላላ ወጪ',
  'Avg. Cost': 'አማካይ ዋጋ',
  'Recent Travels': 'የቅርብ ጊዜ ጉዞዎች',
  'No travel history yet.': 'ገና የጉዞ ታሪክ የለም።',
  'View Full History': 'ሙሉ ታሪክ ይመልከቱ',
  'Ways to use your TarifPay coin': 'የTarifPay ኮይን አጠቃቀም',
  'How to earn': 'እንዴት ማግኘት ይቻላል',
  Activity: 'እንቅስቃሴ',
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
