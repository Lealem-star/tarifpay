import { AdminRole, UserType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { hasPermission, StaffPermission } from '../auth/permissions';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { HttpError } from './error';

export interface AuthPayload {
  driverId?: string;
  passengerId?: string;
  adminId?: string;
  userType?: UserType;
  role?: 'driver' | 'admin' | 'passenger';
  adminRole?: AdminRole;
  email?: string;
  phone?: string;
}

declare global {
  namespace Express {
    interface Request {
      driverId?: string;
      passengerId?: string;
      adminId?: string;
      userType?: UserType;
      adminEmail?: string;
      adminPhone?: string;
      adminRole?: AdminRole;
    }
  }
}

export function signDriverToken(driverId: string): string {
  return jwt.sign(
    { driverId, role: 'driver', userType: UserType.DRIVER } satisfies AuthPayload,
    env.JWT_SECRET,
    { expiresIn: '30d' },
  );
}

export function signPassengerToken(passengerId: string): string {
  return jwt.sign(
    { passengerId, role: 'passenger', userType: UserType.PASSENGER } satisfies AuthPayload,
    env.JWT_SECRET,
    { expiresIn: '30d' },
  );
}

export function signAdminToken(
  emailOrIdentifier: string,
  adminRole: AdminRole = AdminRole.SUPER_ADMIN,
  adminId?: string,
  phone?: string,
): string {
  return jwt.sign(
    {
      role: 'admin',
      userType: UserType.STAFF,
      adminRole,
      email: emailOrIdentifier,
      phone,
      adminId,
    } satisfies AuthPayload,
    env.JWT_SECRET,
    { expiresIn: '7d' },
  );
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new HttpError(401, 'Authentication required'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  let decoded: AuthPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
  } catch {
    next(new HttpError(401, 'Invalid or expired authentication token'));
    return;
  }

  if (!decoded.driverId || decoded.role === 'passenger' || decoded.role === 'admin') {
    next(new HttpError(401, 'Invalid authentication token'));
    return;
  }

  prisma.driver
    .findUnique({
      where: { id: decoded.driverId },
      select: { id: true, isSuspended: true },
    })
    .then((driver) => {
      if (!driver) {
        next(new HttpError(401, 'Driver account not found'));
        return;
      }
      if (driver.isSuspended) {
        next(new HttpError(403, 'Driver account has been suspended. Contact Operations.'));
        return;
      }
      req.driverId = driver.id;
      req.userType = UserType.DRIVER;
      next();
    })
    .catch(next);
}

export function requirePassenger(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new HttpError(401, 'Passenger authentication required'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
    if (decoded.role !== 'passenger' || !decoded.passengerId) {
      next(new HttpError(401, 'Invalid passenger token'));
      return;
    }
    req.passengerId = decoded.passengerId;
    req.userType = UserType.PASSENGER;
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired passenger token'));
  }
}

export function optionalPassenger(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
      if (decoded.role === 'passenger' || decoded.passengerId) {
        if (decoded.role === 'passenger' && decoded.passengerId) {
          req.passengerId = decoded.passengerId;
          req.userType = UserType.PASSENGER;
        }
      }
    } catch {
      // Ignore invalid optional token
    }
  }
  next();
}

/**
 * Verifies the staff JWT and re-checks the staff member's live `role` and `isActive`
 * status in the database on every request.
 */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new HttpError(401, 'Staff authentication required'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  let decoded: AuthPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
  } catch {
    next(new HttpError(401, 'Invalid or expired staff token'));
    return;
  }

  if (
    decoded.role !== 'admin' ||
    (!decoded.email && !decoded.adminId && !decoded.phone)
  ) {
    next(new HttpError(403, 'Staff access required'));
    return;
  }

  const lookupPromise = decoded.adminId
    ? prisma.adminAccount.findUnique({
        where: { id: decoded.adminId },
        select: {
          id: true,
          userType: true,
          role: true,
          isActive: true,
          email: true,
          phone: true,
        },
      })
    : prisma.adminAccount.findFirst({
        where: {
          OR: [
            ...(decoded.phone ? [{ phone: decoded.phone }] : []),
            ...(decoded.email
              ? [{ email: decoded.email.toLowerCase() }, { phone: decoded.email }]
              : []),
          ],
        },
        select: {
          id: true,
          userType: true,
          role: true,
          isActive: true,
          email: true,
          phone: true,
        },
      });

  lookupPromise
    .then((staff) => {
      if (!staff) {
        next(new HttpError(401, 'Staff account not found'));
        return;
      }
      if (!staff.isActive) {
        next(new HttpError(403, 'Staff account has been deactivated'));
        return;
      }

      req.adminId = staff.id;
      req.userType = staff.userType ?? UserType.STAFF;
      req.adminRole = staff.role;
      req.adminPhone = staff.phone;
      req.adminEmail = staff.email ?? staff.phone;
      next();
    })
    .catch(next);
}

export const requireStaff = requireAdmin;

export function requirePermission(...allowedPermissions: StaffPermission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const check = () => {
      if (
        !req.adminRole ||
        !allowedPermissions.some((perm) => hasPermission(req.adminRole, perm))
      ) {
        next(
          new HttpError(
            403,
            'You do not have permission to perform this action.',
          ),
        );
        return;
      }
      next();
    };

    if (req.adminId && req.adminRole) {
      check();
      return;
    }

    requireAdmin(req, _res, (err?: unknown) => {
      if (err) {
        next(err);
        return;
      }
      check();
    });
  };
}

export function requireSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  requireAdmin(req, _res, (err?: unknown) => {
    if (err) {
      next(err);
      return;
    }
    if (req.adminRole !== AdminRole.SUPER_ADMIN) {
      next(new HttpError(403, 'Super Admin authorization required'));
      return;
    }
    next();
  });
}
