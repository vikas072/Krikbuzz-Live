import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  findUserById,
  getOrCreateFirebaseUser,
  toPublicUser,
  type PublicUser,
} from '../db/users.ts';

const JWT_SECRET =
  process.env['JWT_SECRET'] && process.env['JWT_SECRET'].length >= 16
    ? process.env['JWT_SECRET']
    : crypto.randomBytes(32).toString('hex');

const JWT_EXPIRY = '7d';

export interface AuthRequest extends Request {
  user?: PublicUser;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAuthToken(user: PublicUser): string {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      name: user.name,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY },
  );
}

export async function resolveUserFromToken(token: string): Promise<PublicUser | null> {
  if (!token) return null;

  // 1. Verify Krikbuzz JWT issued by /api/auth/login or /api/auth/signup
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { sub?: string };
    const userId = Number(decoded.sub);
    if (Number.isInteger(userId) && userId > 0) {
      const dbUser = await findUserById(userId);
      if (dbUser) {
        return toPublicUser(dbUser);
      }
    }
  } catch {
    // Not a local JWT; fall through to Firebase ID token verification
  }

  // 2. Verify Firebase ID token from Google Sign-In
  try {
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    const email = decodedFirebase.email;
    if (!email) return null;
    const synced = await getOrCreateFirebaseUser(
      decodedFirebase.uid,
      email,
      decodedFirebase.name,
    );
    return toPublicUser(synced);
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const user = await resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }
  req.user = user;
  next();
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const user = await resolveUserFromToken(token);
    if (user) {
      req.user = user;
    }
  }
  next();
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}

/**
 * Sliding-window per-user rate limiter (default: 5 messages per 10 seconds for fan chat).
 */
export class SlidingWindowRateLimiter {
  private readonly timestamps = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  check(key: string): { allowed: boolean; retryAfterMs: number; remaining: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const recent = (this.timestamps.get(key) ?? []).filter((t) => t > cutoff);

    if (recent.length >= this.limit) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(250, oldest + this.windowMs - now);
      this.timestamps.set(key, recent);
      return { allowed: false, retryAfterMs, remaining: 0 };
    }

    recent.push(now);
    this.timestamps.set(key, recent);
    return { allowed: true, retryAfterMs: 0, remaining: this.limit - recent.length };
  }
}

export const chatRateLimiter = new SlidingWindowRateLimiter(5, 10_000);
