import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { HttpError } from './error';

export interface AuthPayload {
  driverId: string;
}

declare global {
  namespace Express {
    interface Request {
      driverId?: string;
    }
  }
}

export function signDriverToken(driverId: string): string {
  return jwt.sign({ driverId } satisfies AuthPayload, env.JWT_SECRET, {
    expiresIn: '30d',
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
