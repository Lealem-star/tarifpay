const TOKEN_KEY = 'tarifpay_admin_token';
const BASE_URL_KEY = 'tarifpay_admin_api_url';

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

export function getAdminToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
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
  const token = getAdminToken();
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

export function formatAddisDate(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    hour12: false,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}
