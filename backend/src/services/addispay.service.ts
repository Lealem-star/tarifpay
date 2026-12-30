import crypto from 'crypto';
import { env } from '../config/env';
import { HttpError } from '../middleware/error';

export class AddisPayGatewayError extends HttpError {
  constructor(
    statusCode: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(statusCode, message);
    this.name = 'AddisPayGatewayError';
  }
}

export interface AddisPayCreateOrderInput {
  txRef: string;
  title: string;
  amount: number;
  phone: string;
  fullName?: string;
  redirectUrl?: string;
  successCallbackUrl?: string;
  errorCallbackUrl?: string;
}

export interface AddisPayCreateOrderResult {
  mode: 'live' | 'sandbox_mock';
  uuid: string;
  checkoutUrl: string | null;
}

export function isAddisPayLiveConfigured(): boolean {
  return env.ADDISPAY_MODE === 'live' && Boolean(env.ADDISPAY_API_KEY);
}

/**
 * Automated AddisPay B2C payout dispatch stays disabled by default until an
 * official verified payout endpoint adapter from devportal.addispay.et is wired.
 */
export function isAddisPayPayoutEnabled(): boolean {
  return env.ADDISPAY_PAYOUT_ENABLED === 'true' && isAddisPayLiveConfigured();
}

function buildCheckoutRedirectUrl(
  rawUrl: string | undefined,
  uuid: string,
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  return trimmed.includes(uuid) ? trimmed : `${trimmed}/${uuid}`;
}

function buildCallbackUrl(
  baseNotifyUrl: string,
  outcome: 'success' | 'error',
): string {
  const separator = baseNotifyUrl.includes('?') ? '&' : '?';
  return `${baseNotifyUrl}${separator}outcome=${outcome}`;
}

/**
 * Calls AddisPay Hosted Checkout API v2 (`POST /checkout-api/v2/create-order`) in live mode,
 * or returns a deterministic sandbox payload when `ADDISPAY_MODE=sandbox_mock`.
 */
export async function createAddisPayOrder(
  input: AddisPayCreateOrderInput,
): Promise<AddisPayCreateOrderResult> {
  if (!isAddisPayLiveConfigured()) {
    return {
      mode: 'sandbox_mock',
      uuid: `AP_SANDBOX_${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      checkoutUrl: null,
    };
  }

  const nameParts = (input.fullName || 'TarifPay Passenger').trim().split(/\s+/);
  const firstName = nameParts[0] || 'TarifPay';
  const lastName = nameParts.slice(1).join(' ') || 'Passenger';
  const accountNumber = `251${input.phone.replace(/\D/g, '').slice(-9)}`;
  const nonce = `ap_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const payload = {
    data: {
      redirect_url: input.redirectUrl || env.ADDISPAY_REDIRECT_URL,
      success_callback_url:
        input.successCallbackUrl ||
        buildCallbackUrl(env.ADDISPAY_NOTIFY_URL, 'success'),
      error_callback_url:
        input.errorCallbackUrl ||
        buildCallbackUrl(env.ADDISPAY_NOTIFY_URL, 'error'),
      order_reason: input.title,
      currency: 'ETB',
      first_name: firstName,
      last_name: lastName,
      order_detail: {
        amount: Number(input.amount.toFixed(2)),
        description: input.title,
      },
      account_number: accountNumber,
      session_expired: '900',
      total_amount: Number(input.amount.toFixed(2)),
      tx_ref: input.txRef,
      nonce,
    },
    message: input.title,
  };

  const baseUrl = env.ADDISPAY_BASE_URL.replace(/\/+$/, '');
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/checkout-api/v2/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Auth: env.ADDISPAY_API_KEY,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    const causeCode =
      err && typeof err === 'object' && 'cause' in err && err.cause && typeof err.cause === 'object' && 'code' in err.cause
        ? String((err.cause as { code?: unknown }).code ?? '')
        : '';
    const detail = causeCode ? ` (${causeCode})` : '';
    throw new AddisPayGatewayError(
      504,
      `Could not reach AddisPay gateway at ${baseUrl}${detail}. Verify your internet/VPN connection or switch ADDISPAY_MODE="sandbox_mock" for offline local testing.`,
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: {
      uuid?: string;
      checkout_url?: string;
    };
    uuid?: string;
    checkout_url?: string;
  };

  const uuid = data.data?.uuid || data.uuid;
  const rawCheckoutUrl = data.data?.checkout_url || data.checkout_url;
  const checkoutUrl = uuid
    ? buildCheckoutRedirectUrl(rawCheckoutUrl, uuid)
    : null;

  if (!res.ok || !uuid || !checkoutUrl) {
    throw new AddisPayGatewayError(
      502,
      data.message || `AddisPay create-order failed (${res.status})`,
      data,
    );
  }

  return {
    mode: 'live',
    uuid,
    checkoutUrl,
  };
}
