import { env } from '../config/env';
import { HttpError } from '../middleware/error';

const GEEZSMS_BASE_URL = 'https://api.geezsms.com/api/v1';
const MAX_SINGLE_SMS_LENGTH = 335;

/**
 * Structured error thrown when GeezSMS configuration, validation,
 * HTTP transport, or API response fails.
 */
export class GeezSmsError extends HttpError {
  constructor(
    statusCode: number,
    message: string,
    public readonly apiPayload?: unknown,
  ) {
    super(statusCode, message);
    this.name = 'GeezSmsError';
  }
}

export interface GeezSmsResponse<T = unknown> {
  error: boolean;
  msg?: string;
  data?: T;
  [key: string]: unknown;
}

export interface SendSingleSmsInput {
  phone: string;
  msg: string;
  callback?: string;
}

export interface SendOtpInput {
  phone: string;
}

export interface BulkSmsContact {
  phone_number: string;
  fname?: string;
  lname?: string;
}

export interface SendBulkSmsInput {
  contacts: BulkSmsContact[];
  msg: string;
  notify_url: string;
  sender_id?: string;
}

export interface GeezSmsConfig {
  token: string;
  shortcodeId?: string;
  senderId?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Normalizes an Ethiopian phone number to `2519...` or `2517...` without `+`.
 * Accepts formats like `0911000000`, `+251911000000`, `251911000000`, or `911000000`.
 */
export function normalizeGeezSmsPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  let normalized = digits;

  if (digits.startsWith('251')) {
    normalized = digits;
  } else if (digits.startsWith('0')) {
    normalized = `251${digits.slice(1)}`;
  } else if (/^[97]\d{8}$/.test(digits)) {
    normalized = `251${digits}`;
  }

  if (!/^251[97]\d{8}$/.test(normalized)) {
    throw new GeezSmsError(
      400,
      'Invalid Ethiopian phone number. Expected format like 251911000000 or 0911000000.',
    );
  }

  return normalized;
}

function resolveConfig(override?: Partial<GeezSmsConfig>): GeezSmsConfig {
  const token = (override?.token ?? env.GEEZSMS_TOKEN).trim();
  if (!token) {
    throw new GeezSmsError(
      503,
      'GEEZSMS_TOKEN is not configured. Set it in backend/.env before calling GeezSMS.',
    );
  }

  return {
    token,
    shortcodeId: (override?.shortcodeId ?? env.GEEZSMS_SHORTCODE_ID)?.trim() || undefined,
    senderId: (override?.senderId ?? env.GEEZSMS_SENDER_ID)?.trim() || undefined,
    baseUrl: override?.baseUrl ?? GEEZSMS_BASE_URL,
    fetchImpl: override?.fetchImpl ?? fetch,
  };
}

async function parseGeezSmsResponse<T>(res: Response): Promise<GeezSmsResponse<T>> {
  const rawText = await res.text();
  let payload: GeezSmsResponse<T>;

  try {
    payload = rawText ? (JSON.parse(rawText) as GeezSmsResponse<T>) : { error: false };
  } catch {
    if (!res.ok) {
      throw new GeezSmsError(
        res.status >= 400 ? res.status : 502,
        `GeezSMS HTTP ${res.status}: ${rawText || res.statusText}`,
      );
    }
    throw new GeezSmsError(502, 'Invalid non-JSON response from GeezSMS', rawText);
  }

  if (!res.ok || payload.error === true) {
    const message =
      (typeof payload.msg === 'string' && payload.msg.trim()) ||
      (typeof payload.message === 'string' && payload.message.trim()) ||
      `GeezSMS request failed (${res.status})`;
    throw new GeezSmsError(
      res.status >= 400 ? res.status : 502,
      `GeezSMS error: ${message}`,
      payload,
    );
  }

  return payload;
}

/**
 * Returns true if `GEEZSMS_TOKEN` is configured in the environment.
 */
export function isGeezSmsConfigured(): boolean {
  return env.GEEZSMS_TOKEN.trim().length > 0;
}

/**
 * Sends a single SMS (supports Unicode/Amharic up to 335 characters) via GeezSMS v1.
 * Endpoint: `POST /api/v1/sms/send`
 */
export async function sendSingleSms(
  input: SendSingleSmsInput,
  configOverride?: Partial<GeezSmsConfig>,
): Promise<GeezSmsResponse> {
  const cfg = resolveConfig(configOverride);
  const phone = normalizeGeezSmsPhone(input.phone);
  const msg = input.msg.trim();

  if (!msg) {
    throw new GeezSmsError(400, 'SMS message text cannot be empty.');
  }
  if (msg.length > MAX_SINGLE_SMS_LENGTH) {
    throw new GeezSmsError(
      400,
      `SMS message must be at most ${MAX_SINGLE_SMS_LENGTH} characters (got ${msg.length}).`,
    );
  }

  const params = new URLSearchParams({
    token: cfg.token,
    phone,
    msg,
  });

  if (cfg.shortcodeId) {
    params.set('shortcode_id', cfg.shortcodeId);
  }
  if (input.callback?.trim()) {
    params.set('callback', input.callback.trim());
  }

  const res = await cfg.fetchImpl!(`${cfg.baseUrl}/sms/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  return parseGeezSmsResponse(res);
}

/**
 * Triggers GeezSMS managed OTP delivery (`POST /api/v1/sms/otp`).
 */
export async function sendOtp(
  input: SendOtpInput,
  configOverride?: Partial<GeezSmsConfig>,
): Promise<GeezSmsResponse> {
  const cfg = resolveConfig(configOverride);
  const phone = normalizeGeezSmsPhone(input.phone);

  const params = new URLSearchParams({
    token: cfg.token,
    phone,
  });

  if (cfg.shortcodeId) {
    params.set('shortcode_id', cfg.shortcodeId);
  }

  const res = await cfg.fetchImpl!(`${cfg.baseUrl}/sms/otp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  return parseGeezSmsResponse(res);
}

/**
 * Sends a bulk SMS batch via GeezSMS (`POST /api/v1/sms/send/bulk`).
 * Supports `[[fname]]` and `[[lname]]` template placeholders.
 */
export async function sendBulkSms(
  input: SendBulkSmsInput,
  configOverride?: Partial<GeezSmsConfig>,
): Promise<GeezSmsResponse> {
  const cfg = resolveConfig(configOverride);
  if (!Array.isArray(input.contacts) || input.contacts.length === 0) {
    throw new GeezSmsError(400, 'At least one contact is required for bulk SMS.');
  }
  if (!input.msg.trim()) {
    throw new GeezSmsError(400, 'Bulk SMS message cannot be empty.');
  }
  if (!input.notify_url.trim()) {
    throw new GeezSmsError(400, 'notify_url is required for GeezSMS bulk SMS.');
  }

  const contacts = input.contacts.map((c) => ({
    phone_number: normalizeGeezSmsPhone(c.phone_number),
    ...(c.fname?.trim() ? { fname: c.fname.trim() } : {}),
    ...(c.lname?.trim() ? { lname: c.lname.trim() } : {}),
  }));

  const senderId = input.sender_id?.trim() || cfg.senderId;

  const body: Record<string, unknown> = {
    token: cfg.token,
    contacts,
    msg: input.msg.trim(),
    notify_url: input.notify_url.trim(),
    ...(senderId ? { sender_id: senderId } : {}),
  };

  const res = await cfg.fetchImpl!(`${cfg.baseUrl}/sms/send/bulk`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  return parseGeezSmsResponse(res);
}

/**
 * Checks the remaining GeezSMS credit balance (`GET /api/v1/balance`).
 */
export async function checkBalance(
  configOverride?: Partial<GeezSmsConfig>,
): Promise<GeezSmsResponse> {
  const cfg = resolveConfig(configOverride);
  const query = new URLSearchParams({ token: cfg.token });

  const res = await cfg.fetchImpl!(`${cfg.baseUrl}/balance?${query.toString()}`, {
    method: 'GET',
    headers: {
      'X-GeezSMS-Key': cfg.token,
    },
  });

  return parseGeezSmsResponse(res);
}
