import { Request } from 'express';
import { prisma } from '../lib/prisma';

export interface AuditEntryInput {
  actorType: 'ADMIN' | 'DRIVER' | 'PASSENGER' | 'SYSTEM';
  actorId?: string | null;
  action: string;
  status: 'SUCCESS' | 'FAILURE';
  req?: Request;
  details?: string;
}

/**
 * Records a security audit event in TiDB (`AuditLog`). Non-blocking so
 * transient logging issues never break user flows.
 */
export function recordAuditLog(input: AuditEntryInput): void {
  const ip = input.req
    ? (input.req.ip || input.req.socket.remoteAddress || '').slice(0, 64)
    : null;
  const uaHeader = input.req?.headers['user-agent'];
  const userAgent =
    typeof uaHeader === 'string' ? uaHeader.slice(0, 255) : null;

  void prisma.auditLog
    .create({
      data: {
        actorType: input.actorType,
        actorId: input.actorId ? input.actorId.slice(0, 128) : null,
        action: input.action.slice(0, 64),
        status: input.status,
        ip,
        userAgent,
        details: input.details ? input.details.slice(0, 500) : null,
      },
    })
    .catch((err) => {
      console.warn('AuditLog write skipped:', err instanceof Error ? err.message : err);
    });
}
