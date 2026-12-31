import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../lib/prisma';

export interface AuditEntryInput {
  actorType: 'ADMIN' | 'DRIVER' | 'PASSENGER' | 'SYSTEM';
  actorId?: string | null;
  action: string;
  status: 'SUCCESS' | 'FAILURE';
  targetType?: string | null;
  targetId?: string | null;
  previousValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  req?: Request;
  details?: string | null;
}

export type AuditTxClient = Pick<Prisma.TransactionClient, 'auditLog'>;

const SECRET_KEY_PATTERN =
  /^(?:password|passwordhash|newpassword|confirmpassword|currentpassword|pin|pinhash|newpin|apikey|api_key|secret|webhooksecret|token|otp|otpcode|authorization|privatekey|passcode)$/i;

const PHONE_KEY_PATTERN = /phone|mobile|tel/i;

const ACCOUNT_KEY_PATTERN =
  /accountnumber|payoutaccountnumber|bankaccount|accountno|walletnumber|^payoutaccount$/i;

const PAYOUT_DEST_PREFIX_PATTERN =
  /^(TELEBIRR|CBE|AWASH|ABYSSINIA|MPESA|BOA|BANK|WALLET):(.+)$/i;

export function isSecretAuditKey(key: string): boolean {
  const compact = key.replace(/[^a-z0-9_]/gi, '');
  return SECRET_KEY_PATTERN.test(compact);
}

/**
 * Masks phone numbers while keeping prefix + last 3 digits visible for troubleshooting.
 * Examples: "+251934551781" -> "+25193****781", "0934551781" -> "093****781".
 */
export function maskPhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('*')) return trimmed;
  const keepStart = trimmed.startsWith('+') ? 6 : trimmed.length >= 9 ? 3 : 2;
  const keepEnd = trimmed.length >= 7 ? 3 : 2;
  if (trimmed.length <= keepStart + keepEnd) {
    return `${'*'.repeat(Math.max(1, trimmed.length - 2))}${trimmed.slice(-2)}`;
  }
  const maskedLen = Math.max(3, trimmed.length - keepStart - keepEnd);
  return `${trimmed.slice(0, keepStart)}${'*'.repeat(maskedLen)}${trimmed.slice(-keepEnd)}`;
}

/**
 * Masks bank/wallet account numbers while preserving channel prefix (if any) and last 4 chars.
 * Examples: "1000123456789" -> "*********6789", "CBE:1000123456789" -> "CBE:*********6789".
 */
export function maskAccountNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('*')) return trimmed;

  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx < trimmed.length - 1) {
    const prefix = trimmed.slice(0, colonIdx + 1);
    const rest = trimmed.slice(colonIdx + 1).trim();
    return `${prefix}${maskAccountNumber(rest)}`;
  }

  if (trimmed.length <= 4) {
    return '*'.repeat(trimmed.length);
  }
  return `${'*'.repeat(trimmed.length - 4)}${trimmed.slice(-4)}`;
}

export function sanitizeAuditActorId(actorId?: string | null): string | null {
  if (!actorId) return null;
  const trimmed = actorId.trim();
  if (!trimmed) return null;
  const sanitized = /^\+?\d{8,15}$/.test(trimmed) ? maskPhone(trimmed) : trimmed;
  return sanitized.slice(0, 128);
}

function normalizeScalar(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null) return null;
  if (value instanceof Prisma.Decimal) {
    return value.toFixed(2);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
}

export function sanitizeAuditValue(value: unknown, keyHint = ''): unknown {
  if (keyHint && isSecretAuditKey(keyHint)) {
    return '[REDACTED]';
  }

  const normalized = normalizeScalar(value);
  if (
    normalized === null ||
    typeof normalized === 'number' ||
    typeof normalized === 'boolean'
  ) {
    return normalized;
  }

  if (typeof normalized === 'string') {
    if (PHONE_KEY_PATTERN.test(keyHint)) {
      return maskPhone(normalized);
    }
    if (ACCOUNT_KEY_PATTERN.test(keyHint)) {
      return maskAccountNumber(normalized);
    }
    if (keyHint === 'reference' && PAYOUT_DEST_PREFIX_PATTERN.test(normalized)) {
      return maskAccountNumber(normalized);
    }
    return normalized;
  }

  if (Array.isArray(normalized)) {
    return normalized.map((entry) => sanitizeAuditValue(entry, keyHint));
  }

  if (typeof normalized === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(normalized as Record<string, unknown>)) {
      if (isSecretAuditKey(k)) continue;
      out[k] = sanitizeAuditValue(v, k);
    }
    return out;
  }

  return String(normalized);
}

export function sanitizeAuditObject(
  obj?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!obj) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (isSecretAuditKey(k)) continue;
    out[k] = sanitizeAuditValue(v, k);
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Computes sanitized old/new diffs containing ONLY fields that actually changed.
 * Secret fields (passwords, PINs, API keys, OTPs) are omitted and never stored.
 */
export function diffAuditValues(
  previousObj: Record<string, unknown> | null,
  nextObj: Record<string, unknown>,
): {
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
} {
  if (!previousObj) {
    return {
      previousValues: null,
      newValues: sanitizeAuditObject(nextObj),
    };
  }

  const prevOut: Record<string, unknown> = {};
  const nextOut: Record<string, unknown> = {};
  const keys = new Set([
    ...Object.keys(previousObj),
    ...Object.keys(nextObj),
  ]);

  for (const key of keys) {
    if (isSecretAuditKey(key)) continue;
    const prevSan = sanitizeAuditValue(previousObj[key], key);
    const nextSan = sanitizeAuditValue(nextObj[key], key);
    if (JSON.stringify(prevSan) !== JSON.stringify(nextSan)) {
      prevOut[key] = prevSan;
      nextOut[key] = nextSan;
    }
  }

  return {
    previousValues: Object.keys(prevOut).length > 0 ? prevOut : null,
    newValues: Object.keys(nextOut).length > 0 ? nextOut : null,
  };
}

function extractRequestMeta(req?: Request): {
  ip: string | null;
  userAgent: string | null;
} {
  const ip = req
    ? (req.ip || req.socket?.remoteAddress || '').slice(0, 64) || null
    : null;
  const uaHeader = req?.headers?.['user-agent'];
  const userAgent =
    typeof uaHeader === 'string' ? uaHeader.slice(0, 255) : null;
  return { ip, userAgent };
}

function buildAuditData(input: AuditEntryInput): Prisma.AuditLogCreateInput {
  const { ip, userAgent } = extractRequestMeta(input.req);
  const sanitizedPrev = sanitizeAuditObject(input.previousValues);
  const sanitizedNext = sanitizeAuditObject(input.newValues);

  return {
    actorType: input.actorType,
    actorId: sanitizeAuditActorId(input.actorId),
    action: input.action.slice(0, 64),
    status: input.status,
    targetType: input.targetType ? input.targetType.slice(0, 48) : null,
    targetId: input.targetId ? input.targetId.slice(0, 128) : null,
    previousValues: sanitizedPrev ? JSON.stringify(sanitizedPrev) : null,
    newValues: sanitizedNext ? JSON.stringify(sanitizedNext) : null,
    ip,
    userAgent,
    details: input.details ?? null,
  };
}

/**
 * Records a sensitive audit event INSIDE the enclosing database transaction.
 * Does NOT swallow errors: if writing the audit row fails, the caller's transaction
 * rolls back so the business change and audit log succeed or fail atomically.
 */
export async function recordSensitiveAuditLog(
  tx: AuditTxClient,
  input: AuditEntryInput,
): Promise<void> {
  await tx.auditLog.create({
    data: buildAuditData(input),
  });
}

/**
 * Records non-transactional operational telemetry (e.g., failed logins, webhook alerts).
 * Non-blocking so transient audit logging issues never block user or webhook requests.
 */
export function recordAuditLog(input: AuditEntryInput): void {
  void prisma.auditLog
    .create({
      data: buildAuditData(input),
    })
    .catch((err) => {
      console.warn(
        'AuditLog write skipped:',
        err instanceof Error ? err.message : err,
      );
    });
}
