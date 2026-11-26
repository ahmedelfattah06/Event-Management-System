import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from './env';

const BCRYPT_ROUNDS = 10;

export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_ROUNDS);
export const comparePassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

export interface JwtPayload {
  sub: string;
  role: string;
}

export const signAccessToken = (payload: JwtPayload) =>
  jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as SignOptions);

export const verifyAccessToken = (token: string): JwtPayload =>
  jwt.verify(token, env.jwtSecret) as JwtPayload;

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');
export const randomCode = (length = 6) => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
};

const b64url = (buf: Buffer) =>
  buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const hmac = (data: string) =>
  crypto.createHmac('sha256', env.qrSecret).update(data).digest('hex');

/** QR token = base64url(ticketId + "." + 16 random bytes) + "." + HMAC-SHA256 signature. */
export function createQrToken(ticketId: string): string {
  const payload = `${ticketId}.${crypto.randomBytes(16).toString('hex')}`;
  const encoded = b64url(Buffer.from(payload, 'utf8'));
  return `${encoded}.${hmac(encoded)}`;
}

/** Verifies the signature first, then returns the ticket id (or null). */
export function verifyQrToken(token: string): string | null {
  if (typeof token !== 'string' || token.length > 400) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expected = hmac(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = Buffer.from(encoded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(
      'utf8',
    );
    const [ticketId] = decoded.split('.');
    return ticketId || null;
  } catch {
    return null;
  }
}
