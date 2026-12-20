import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { HttpError } from './error';

export interface AuthPayload {
  driverId?: string;
  passengerId?: string;
  role?: 'driver' | 'admin' | 'passenger';
  email?: string;
}

declare global {
  namespace Express {
    interface Request {
      driverId?: string;
      passengerId?: string;
      adminEmail?: string;
    }
  }
}

export function signDriverToken(driverId: string): string {
  return jwt.sign({ driverId, role: 'driver' } satisfies AuthPayload, env.JWT_SECRET, {
    expiresIn: '30d',
  });
}

export function signPassengerToken(passengerId: string): string {
  return jwt.sign({ passengerId, role: 'passenger' } satisfies AuthPayload, env.JWT_SECRET, {
    expiresIn: '30d',
  });
}

export function signAdminToken(email: string): string {
  return jwt.sign({ role: 'admin', email } satisfies AuthPayload, env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new HttpError(401, 'Authentication required'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
    if (!decoded.driverId) {
      next(new HttpError(401, 'Invalid authentication token'));
      return;
    }
    req.driverId = decoded.driverId;
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired authentication token'));
  }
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
      if (decoded.role === 'passenger' && decoded.passengerId) {
        req.passengerId = decoded.passengerId;
      }
    } catch {
      // Ignore invalid optional token
    }
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new HttpError(401, 'Admin authentication required'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
    if (decoded.role !== 'admin' || !decoded.email) {
      next(new HttpError(403, 'Admin access required'));
      return;
    }
    req.adminEmail = decoded.email;
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired admin token'));
  }
}
