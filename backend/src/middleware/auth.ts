import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../lib/security';
import { forbidden, unauthorized } from '../lib/errors';

export type Role = 'ATTENDEE' | 'ORGANIZER' | 'STAFF' | 'ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  isApproved: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized();
    const token = header.slice(7);
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw unauthorized('Your session has expired. Sign in again.');
    }
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, role: true, isActive: true, isApproved: true },
    });
    if (!user) throw unauthorized('Your account no longer exists.');
    if (!user.isActive) throw forbidden('This account is deactivated. Contact an administrator.');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role as Role)) {
      return next(forbidden('Your role cannot access this resource.'));
    }
    next();
  };
}

export const requireAuth = authenticate;
