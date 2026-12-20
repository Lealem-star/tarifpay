import type { Lang } from '../types';

const TOKEN_KEY = 'tarifpay_miniapp_token';
const BASE_URL_KEY = 'tarifpay_miniapp_api_url';

export const DEFAULT_LOCAL_API = 'http://localhost:4000/api/v1';
export const DEFAULT_RENDER_API = 'https://tarifpay.onrender.com/api/v1';

export function getApiBaseUrl(): string {
  const saved = localStorage.getItem(BASE_URL_KEY);
  if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (envUrl && envUrl.trim()) || DEFAULT_RENDER_API;
}

export function setApiBaseUrl(url: string) {
  localStorage.setItem(BASE_URL_KEY, url.trim().replace(/\/+$/, ''));
}

export function getPassengerToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setPassengerToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getPassengerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { error?: string }).error || `Request failed (${res.status})`,
    );
  }
  return data as T;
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
  Seat: 'መቀመጫ',
  AMOUNT: 'መጠን',
  PAY: 'ልክፈል',
};

export function tr(lang: Lang, key: string): string {
  if (lang === 'am' && AM_STRINGS[key]) {
    return AM_STRINGS[key];
  }
  return key;
}
