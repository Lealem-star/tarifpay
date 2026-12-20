interface MacleBridge {
  getAuthCode?: (opts: {
    scopes?: string[];
    success?: (res: { authCode?: string; token?: string }) => void;
    fail?: (err: unknown) => void;
  }) => void;
  startPay?: (opts: {
    rawRequest: string;
    success?: (res: unknown) => void;
    fail?: (err: unknown) => void;
  }) => void;
  scan?: (opts: {
    type?: string;
    success?: (res: { code?: string; result?: string }) => void;
    fail?: (err: unknown) => void;
  }) => void;
}

declare global {
  interface Window {
    ma?: MacleBridge;
    macle?: MacleBridge;
  }
}

function getMacle(): MacleBridge | null {
  if (typeof window === 'undefined') return null;
  return window.ma ?? window.macle ?? null;
}

export function isRunningInsideSuperApp(): boolean {
  return getMacle() !== null;
}

/**
 * Requests an auth code from Telebirr SuperApp (`ma.getAuthCode`),
 * or returns a deterministic sandbox auth code in browser mode.
 */
export async function getTelebirrAuthCode(): Promise<string> {
  const ma = getMacle();
  if (!ma?.getAuthCode) {
    return 'sandbox_macle_auth_code';
  }

  return new Promise((resolve, reject) => {
    ma.getAuthCode!({
      scopes: ['auth_user'],
      success: (res) => resolve(res.authCode || res.token || 'sandbox_macle_auth_code'),
      fail: (err) => reject(err),
    });
  });
}

/**
 * Invokes native Telebirr payment (`ma.startPay`) inside Macle SuperApp.
 * Returns `true` if handled natively, or `false` if browser sandbox PIN sheet should confirm.
 */
export async function startNativeTelebirrPay(rawRequest: string): Promise<boolean> {
  const ma = getMacle();
  if (!ma?.startPay) {
    return false;
  }

  await new Promise<void>((resolve, reject) => {
    ma.startPay!({
      rawRequest,
      success: () => resolve(),
      fail: (err) => reject(err),
    });
  });
  return true;
}

/**
 * Invokes Macle QR scanner if available inside Telebirr SuperApp.
 */
export async function scanDriverQr(): Promise<string | null> {
  const ma = getMacle();
  if (!ma?.scan) {
    return null;
  }

  return new Promise((resolve) => {
    ma.scan!({
      type: 'qr',
      success: (res) => resolve(res.code || res.result || null),
      fail: () => resolve(null),
    });
  });
}
