import crypto from 'crypto';
import { env } from '../config/env';
import { HttpError } from '../middleware/error';

export class TelebirrGatewayError extends HttpError {
  constructor(statusCode: number, message: string, public readonly details?: unknown) {
    super(statusCode, message);
    this.name = 'TelebirrGatewayError';
  }
}

export interface TelebirrPreOrderInput {
  merchOrderId: string;
  title: string;
  amount: number;
  notifyUrl?: string;
}

export interface TelebirrPreOrderResult {
  mode: 'live' | 'sandbox_mock';
  prepayId: string;
  rawRequest: string;
}

export interface TelebirrIdentityResult {
  mode: 'live' | 'sandbox_mock';
  openId: string;
  fullName: string;
  phone?: string;
}

function normalizePem(raw: string, headerType: 'PRIVATE KEY' | 'PUBLIC KEY'): string {
  const unescaped = raw.replace(/\\n/g, '\n').trim();
  if (unescaped.includes('BEGIN ')) return unescaped;
  const wrapped = unescaped.match(/.{1,64}/g)?.join('\n') ?? unescaped;
  return `-----BEGIN ${headerType}-----\n${wrapped}\n-----END ${headerType}-----`;
}

/**
 * Checks whether live Ethio telecom SuperApp gateway credentials are configured.
 */
export function isTelebirrLiveConfigured(): boolean {
  return (
    env.TELEBIRR_MODE === 'live' &&
    Boolean(
      env.TELEBIRR_FABRIC_APP_ID &&
        env.TELEBIRR_APP_SECRET &&
        env.TELEBIRR_MERCHANT_APP_ID &&
        env.TELEBIRR_MERCHANT_CODE &&
        env.TELEBIRR_PRIVATE_KEY,
    )
  );
}

/**
 * Builds Telebirr canonical sorted query string excluding `sign` and `sign_type`.
 */
export function buildCanonicalSignString(
  fields: Record<string, string | number | undefined | null>,
): string {
  return Object.keys(fields)
    .filter((k) => k !== 'sign' && k !== 'sign_type' && fields[k] !== undefined && fields[k] !== null && fields[k] !== '')
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('&');
}

/**
 * Signs a Telebirr request payload using RSA-SHA256 (`SHA256WithRSA`).
 */
export function signTelebirrPayload(
  fields: Record<string, string | number | undefined | null>,
  privateKeyPem?: string,
): string {
  const key = normalizePem(privateKeyPem ?? env.TELEBIRR_PRIVATE_KEY, 'PRIVATE KEY');
  const canonical = buildCanonicalSignString(fields);
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(canonical, 'utf8');
  return signer.sign(key, 'base64');
}

/**
 * Verifies an incoming Telebirr webhook payload signature using `TELEBIRR_PUBLIC_KEY`.
 */
export function verifyTelebirrSignature(
  payload: Record<string, unknown>,
  publicKeyPem?: string,
): boolean {
  const signature = typeof payload.sign === 'string' ? payload.sign : '';
  if (!signature) return false;
  const keyRaw = publicKeyPem ?? env.TELEBIRR_PUBLIC_KEY;
  if (!keyRaw) return false;

  const flat: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (typeof v === 'string' || typeof v === 'number') {
      flat[k] = v;
    }
  }

  const canonical = buildCanonicalSignString(flat);
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(canonical, 'utf8');
  return verifier.verify(normalizePem(keyRaw, 'PUBLIC KEY'), signature, 'base64');
}

/**
 * Calls Telebirr `applyFabricToken` (`POST /payment/v1/token`).
 */
export async function applyFabricToken(): Promise<string> {
  const res = await fetch(`${env.TELEBIRR_BASE_URL}/payment/v1/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-APP-Key': env.TELEBIRR_FABRIC_APP_ID,
    },
    body: JSON.stringify({
      appSecret: env.TELEBIRR_APP_SECRET,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { token?: string; errorMsg?: string };
  if (!res.ok || !data.token) {
    throw new TelebirrGatewayError(
      502,
      data.errorMsg || `Telebirr applyFabricToken failed (${res.status})`,
      data,
    );
  }
  return data.token;
}

/**
 * Resolves passenger identity from a Macle Mini App `authToken` (`ma.getAuthCode()`).
 * Falls back to deterministic sandbox identity when `TELEBIRR_MODE=sandbox_mock`.
 */
export async function resolveMiniAppIdentity(input: {
  authCode: string;
  demoName?: string;
  demoPhone?: string;
}): Promise<TelebirrIdentityResult> {
  if (!isTelebirrLiveConfigured()) {
    const cleanPhone = (input.demoPhone || '911000000').replace(/\D/g, '').slice(-9);
    return {
      mode: 'sandbox_mock',
      openId: `tb_sandbox_${cleanPhone}`,
      fullName: input.demoName?.trim() || 'Lealem',
      phone: cleanPhone,
    };
  }

  const fabricToken = await applyFabricToken();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = crypto.randomBytes(16).toString('hex');

  const bizContent = {
    access_token: input.authCode,
    trade_type: 'InApp',
    appid: env.TELEBIRR_MERCHANT_APP_ID,
    resource_type: 'OpenId',
  };

  const signFields = {
    timestamp,
    method: 'payment.authtoken',
    nonce_str: nonceStr,
    version: '1.0',
    ...bizContent,
  };

  const sign = signTelebirrPayload(signFields);
  const res = await fetch(`${env.TELEBIRR_BASE_URL}/payment/v1/auth/authToken`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-APP-Key': env.TELEBIRR_FABRIC_APP_ID,
      Authorization: fabricToken,
    },
    body: JSON.stringify({
      timestamp,
      method: 'payment.authtoken',
      nonce_str: nonceStr,
      sign_type: 'SHA256WithRSA',
      sign,
      version: '1.0',
      biz_content: bizContent,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    result?: string;
    msg?: string;
    biz_content?: { open_id?: string; identityId?: string; nickName?: string };
  };

  if (!res.ok || !data.biz_content?.open_id) {
    throw new TelebirrGatewayError(
      502,
      data.msg || `Telebirr authToken failed (${res.status})`,
      data,
    );
  }

  return {
    mode: 'live',
    openId: data.biz_content.open_id,
    fullName: data.biz_content.nickName || 'Telebirr Rider',
    phone: data.biz_content.identityId,
  };
}

/**
 * Creates a Telebirr InApp pre-order (`payment/v1/merchant/preOrder`) and returns
 * `prepayId` + signed `rawRequest` for `ma.startPay` in the Macle Mini App.
 */
export async function createTelebirrPreOrder(
  input: TelebirrPreOrderInput,
): Promise<TelebirrPreOrderResult> {
  if (!isTelebirrLiveConfigured()) {
    const prepayId = `TB_SANDBOX_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const rawRequest = new URLSearchParams({
      appid: env.TELEBIRR_MERCHANT_APP_ID || 'sandbox_merchant_app',
      merch_code: env.TELEBIRR_MERCHANT_CODE || '666626',
      nonce_str: crypto.randomBytes(8).toString('hex'),
      prepay_id: prepayId,
      timestamp: String(Math.floor(Date.now() / 1000)),
      sign_type: 'SHA256WithRSA',
      sign: 'SANDBOX_MOCK_SIGNATURE',
    }).toString();

    return {
      mode: 'sandbox_mock',
      prepayId,
      rawRequest,
    };
  }

  const fabricToken = await applyFabricToken();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = crypto.randomBytes(16).toString('hex');
  const notifyUrl = input.notifyUrl || env.TELEBIRR_NOTIFY_URL;

  const bizContent = {
    notify_url: notifyUrl,
    appid: env.TELEBIRR_MERCHANT_APP_ID,
    merch_code: env.TELEBIRR_MERCHANT_CODE,
    merch_order_id: input.merchOrderId,
    trade_type: 'InApp',
    title: input.title,
    total_amount: input.amount.toFixed(2),
    trans_currency: 'ETB',
    timeout_express: '15m',
    business_type: 'BuyGoods',
    payee_identifier: env.TELEBIRR_MERCHANT_CODE,
    payee_identifier_type: '04',
    payee_type: '5000',
  };

  const sign = signTelebirrPayload({
    timestamp,
    method: 'payment.preorder',
    nonce_str: nonceStr,
    version: '1.0',
    ...bizContent,
  });

  const res = await fetch(`${env.TELEBIRR_BASE_URL}/payment/v1/merchant/preOrder`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-APP-Key': env.TELEBIRR_FABRIC_APP_ID,
      Authorization: fabricToken,
    },
    body: JSON.stringify({
      timestamp,
      method: 'payment.preorder',
      nonce_str: nonceStr,
      sign_type: 'SHA256WithRSA',
      sign,
      version: '1.0',
      biz_content: bizContent,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    result?: string;
    msg?: string;
    biz_content?: { prepay_id?: string };
  };

  const prepayId = data.biz_content?.prepay_id;
  if (!res.ok || !prepayId) {
    throw new TelebirrGatewayError(
      502,
      data.msg || `Telebirr preOrder failed (${res.status})`,
      data,
    );
  }

  const rawParams: Record<string, string> = {
    appid: env.TELEBIRR_MERCHANT_APP_ID,
    merch_code: env.TELEBIRR_MERCHANT_CODE,
    nonce_str: crypto.randomBytes(16).toString('hex'),
    prepay_id: prepayId,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const rawSign = signTelebirrPayload(rawParams);
  const rawRequest = new URLSearchParams({
    ...rawParams,
    sign: rawSign,
    sign_type: 'SHA256WithRSA',
  }).toString();

  return {
    mode: 'live',
    prepayId,
    rawRequest,
  };
}
