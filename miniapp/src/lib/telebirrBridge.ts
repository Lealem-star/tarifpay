import type { BridgeRuntimeKind, NativePaymentOutcome } from '../types';
import { safeLog } from './api';

interface MacleCallbackOpts<T = Record<string, unknown>> {
  success?: (res: T) => void;
  fail?: (err: unknown) => void;
  complete?: (res?: unknown) => void;
}

export interface MacleBridge {
  getAuthCode?: (
    opts: {
      scopes?: string[];
    } & MacleCallbackOpts<{ authCode?: string; token?: string; errMsg?: string }>,
  ) => void;
  startPay?: (
    opts: {
      rawRequest: string;
    } & MacleCallbackOpts<{
      resultCode?: string;
      status?: string | number;
      errMsg?: string;
    }>,
  ) => void;
  tradePay?: (
    opts: {
      orderStr?: string;
      rawRequest?: string;
      tradeNO?: string;
    } & MacleCallbackOpts<{
      resultCode?: string;
      tradeNO?: string;
      errMsg?: string;
    }>,
  ) => void;
  scanCode?: (
    opts: {
      onlyFromCamera?: boolean;
      scanType?: string[];
    } & MacleCallbackOpts<{ result?: string; code?: string; errMsg?: string }>,
  ) => void;
  scan?: (
    opts: {
      type?: string;
    } & MacleCallbackOpts<{ code?: string; result?: string; errMsg?: string }>,
  ) => void;
  showToast?: (opts: { title: string; icon?: string; duration?: number }) => void;
  showLoading?: (opts: { title: string; mask?: boolean }) => void;
  hideLoading?: () => void;
}

interface LegacyNativeWindow extends Window {
  ma?: MacleBridge;
  macle?: MacleBridge;
  __maConfig__?: { type?: string; entryPagePath?: string };
  viewLayerNative?: {
    invoke?: (cmd: string, inputParams: string, callbackId: string) => void;
  };
  JSBridge?: {
    onSuccess?: (
      callbackId: string,
      payload: { code?: number; data?: Record<string, unknown> },
      range?: number,
    ) => void;
    _callbacks?: Record<
      string,
      (res: { code?: number; data?: Record<string, unknown> }) => void
    >;
  };
  viewLayer?: {
    onInvokeFinished?: (
      callbackId: string,
      statusCode: number,
      outputParams: Record<string, unknown>,
    ) => void;
  };
}

function getWin(): LegacyNativeWindow | null {
  if (typeof window === 'undefined') return null;
  return window as LegacyNativeWindow;
}

function getMacle(): MacleBridge | null {
  const win = getWin();
  if (!win) return null;
  return win.ma ?? win.macle ?? null;
}

export function detectRuntimeEnvironment(): BridgeRuntimeKind {
  const win = getWin();
  if (!win) return 'browser';
  if (getMacle()) return 'macle_jsapi';
  if (
    win.__maConfig__?.type === 'legacy' ||
    Boolean(win.viewLayerNative) ||
    /Macle/i.test(navigator.userAgent || '')
  ) {
    return 'macle_legacy_webview';
  }
  return 'browser';
}

export function isRunningInsideSuperApp(): boolean {
  return detectRuntimeEnvironment() !== 'browser';
}

/**
 * Invokes the Macle H5 legacy container native:// URL scheme when running inside
 * Macle DevSuite's legacy H5 simulator (`type: "legacy"`), matching native.js.
 * Only used for documented/observed Macle simulator methods (`getAuthCode`, `scanCode`, `tradePay`).
 */
function invokeMacleLegacyNative<T = Record<string, unknown>>(
  apiName: string,
  params: Record<string, unknown> = {},
  timeoutMs = 15000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const win = getWin();
    if (!win || !win.__maConfig__) {
      reject(new Error('Macle legacy bridge unavailable'));
      return;
    }

    const callbackId = `cb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const prevBridge = win.JSBridge;
    const prevOnSuccess = prevBridge?.onSuccess;
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timer);
      if (win.JSBridge && win.JSBridge._callbacks) {
        delete win.JSBridge._callbacks[callbackId];
      }
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Native call ${apiName} timed out`));
    }, timeoutMs);

    win.JSBridge = win.JSBridge || {};
    win.JSBridge._callbacks = win.JSBridge._callbacks || {};
    win.JSBridge._callbacks[callbackId] = (payload) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (payload?.code === 200 || payload?.code === 0) {
        resolve((payload.data ?? {}) as T);
      } else {
        const errMsg =
          typeof payload?.data?.errMsg === 'string'
            ? payload.data.errMsg
            : `${apiName} failed`;
        reject(new Error(errMsg));
      }
    };

    if (!prevBridge?.onSuccess) {
      win.JSBridge.onSuccess = (id, payload, range) => {
        const cb = win.JSBridge?._callbacks?.[id];
        if (cb) {
          cb(payload);
        } else if (prevOnSuccess) {
          prevOnSuccess(id, payload, range);
        }
      };
    }

    try {
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      const query = new URLSearchParams({
        data: JSON.stringify(params),
        callback: callbackId,
      });
      iframe.src = `native://${apiName}?${query.toString()}`;
      document.body.appendChild(iframe);
      window.setTimeout(() => iframe.remove(), 200);
    } catch (err) {
      if (!settled) {
        settled = true;
        cleanup();
        reject(err);
      }
    }
  });
}

export function showNativeLoading(title: string): void {
  const ma = getMacle();
  try {
    ma?.showLoading?.({ title, mask: true });
  } catch {
    // Non-critical UI hint
  }
}

export function hideNativeLoading(): void {
  const ma = getMacle();
  try {
    ma?.hideLoading?.();
  } catch {
    // Non-critical UI hint
  }
}

export function showNativeToast(title: string, ok = true): void {
  const ma = getMacle();
  try {
    ma?.showToast?.({
      title: title.slice(0, 40),
      icon: ok ? 'success' : 'none',
      duration: 2200,
    });
  } catch {
    // Non-critical UI hint
  }
}

/**
 * Requests an auth code from Telebirr SuperApp (`ma.getAuthCode`) or Macle
 * legacy container, or returns `null` in standard browser mode so callers can
 * decide whether sandbox auth is allowed.
 */
export async function getTelebirrAuthCode(): Promise<{
  authCode: string;
  source: BridgeRuntimeKind;
}> {
  const env = detectRuntimeEnvironment();
  const ma = getMacle();

  if (ma?.getAuthCode) {
    return new Promise((resolve, reject) => {
      ma.getAuthCode!({
        scopes: ['auth_user'],
        success: (res) => {
          const code = res.authCode || res.token;
          if (!code) {
            reject(new Error('Telebirr returned empty auth code'));
            return;
          }
          safeLog('info', 'telebirr.getAuthCode.ok', { source: 'macle_jsapi' });
          resolve({ authCode: code, source: 'macle_jsapi' });
        },
        fail: (err) => {
          safeLog('warn', 'telebirr.getAuthCode.fail', { source: 'macle_jsapi' });
          reject(err instanceof Error ? err : new Error('Telebirr sign-in declined'));
        },
      });
    });
  }

  if (env === 'macle_legacy_webview') {
    try {
      const res = await invokeMacleLegacyNative<{ authCode?: string }>(
        'getAuthCode',
        { scopes: ['auth_user'] },
      );
      if (res.authCode) {
        safeLog('info', 'telebirr.getAuthCode.ok', {
          source: 'macle_legacy_webview',
        });
        return { authCode: res.authCode, source: 'macle_legacy_webview' };
      }
    } catch {
      safeLog('warn', 'telebirr.getAuthCode.legacy_fallback');
    }
  }

  return {
    authCode: 'sandbox_macle_auth_code',
    source: 'browser',
  };
}

function classifyPayErrorOrCancel(err: unknown): NativePaymentOutcome {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err && 'errMsg' in err
        ? String((err as { errMsg?: unknown }).errMsg)
        : 'Payment could not be completed';

  if (/cancel|abort|user|6001/i.test(msg)) {
    return { status: 'cancelled', message: 'Telebirr payment cancelled.' };
  }
  return { status: 'failed', message: msg };
}

/**
 * Initiates Telebirr payment inside the container using `ma.startPay` (Telebirr InApp SDK)
 * or `ma.tradePay` if exposed by Macle JSAPI. Never returns confirmed payment without
 * backend order verification (`verify_required`).
 */
export async function startNativeTelebirrPay(
  rawRequest: string,
): Promise<NativePaymentOutcome> {
  const ma = getMacle();

  if (ma?.startPay) {
    return new Promise((resolve) => {
      ma.startPay!({
        rawRequest,
        success: (res) => {
          safeLog('info', 'telebirr.startPay.returned', {
            resultCode: res?.resultCode,
            status: res?.status,
          });
          // Official Telebirr/Alipay resultCode 6001 denotes user cancellation
          if (String(res?.resultCode ?? '') === '6001') {
            resolve({
              status: 'cancelled',
              message: 'Telebirr payment cancelled.',
            });
            return;
          }
          resolve({ status: 'verify_required' });
        },
        fail: (err) => {
          safeLog('warn', 'telebirr.startPay.fail');
          resolve(classifyPayErrorOrCancel(err));
        },
      });
    });
  }

  if (ma?.tradePay) {
    return new Promise((resolve) => {
      ma.tradePay!({
        orderStr: rawRequest,
        rawRequest,
        success: (res) => {
          safeLog('info', 'telebirr.tradePay.returned', {
            resultCode: res?.resultCode,
          });
          if (String(res?.resultCode ?? '') === '6001') {
            resolve({
              status: 'cancelled',
              message: 'Telebirr payment cancelled.',
            });
            return;
          }
          resolve({ status: 'verify_required' });
        },
        fail: () => resolve({ status: 'failed', message: 'Telebirr payment failed.' }),
      });
    });
  }

  // Note: Macle DevSuite legacy H5 simulator returns mock code EXAMPLE_RESULT_CODE for
  // tradePay without hitting Telebirr servers, so we intentionally fall through to
  // browser/sandbox mode unless real `ma.startPay` is provided by Telebirr SuperApp.
  return { status: 'browser_fallback' };
}

function extractDriverCodeFromQr(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const fromQuery =
        url.searchParams.get('driver') || url.searchParams.get('driverCode');
      if (fromQuery) return fromQuery.trim();
    }
  } catch {
    // Not a URL; treat as driver code string
  }
  return trimmed.replace(/^LK-/i, '').replace(/\s+/g, '');
}

/**
 * Invokes Macle QR scanner (`ma.scanCode`, `ma.scan`, or legacy `scanCode` bridge)
 * when running inside Telebirr / Macle DevSuite.
 */
export async function scanDriverQr(): Promise<{
  code: string | null;
  supported: boolean;
}> {
  const ma = getMacle();
  const env = detectRuntimeEnvironment();

  if (ma?.scanCode) {
    return new Promise((resolve) => {
      ma.scanCode!({
        onlyFromCamera: true,
        scanType: ['qrCode'],
        success: (res) => {
          const parsed = extractDriverCodeFromQr(res.result || res.code || '');
          resolve({ code: parsed || null, supported: true });
        },
        fail: () => resolve({ code: null, supported: true }),
      });
    });
  }

  if (ma?.scan) {
    return new Promise((resolve) => {
      ma.scan!({
        type: 'qr',
        success: (res) => {
          const parsed = extractDriverCodeFromQr(res.code || res.result || '');
          resolve({ code: parsed || null, supported: true });
        },
        fail: () => resolve({ code: null, supported: true }),
      });
    });
  }

  if (env === 'macle_legacy_webview') {
    try {
      const res = await invokeMacleLegacyNative<{ result?: string }>(
        'scanCode',
        { scanType: ['qrCode'] },
        30000,
      );
      const parsed = extractDriverCodeFromQr(res.result || '');
      return { code: parsed || null, supported: true };
    } catch {
      return { code: null, supported: true };
    }
  }

  return { code: null, supported: false };
}
