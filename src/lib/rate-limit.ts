import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_LOCKOUT_MINUTES = 15;

export interface RateLimitOptions {
  maxAttempts?: number;
  lockoutMinutes?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  overBudget?: boolean;
  remainingAttempts: number;
  lockedUntil?: Date | null;
  message?: string;
}

/**
 * Checks if the given key (e.g. IP or username) is currently locked out.
 */
export async function checkRateLimit(key: string, options?: RateLimitOptions): Promise<RateLimitResult> {
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const now = new Date();
  const record = await prisma.loginAttempt.findUnique({
    where: { key },
  });

  if (!record) {
    return { allowed: true, remainingAttempts: maxAttempts };
  }

  // A partially used quota must expire even if the threshold is never reached.
  const windowStart = new Date(now.getTime() - (options?.lockoutMinutes ?? DEFAULT_LOCKOUT_MINUTES) * 60000);
  if (!record.lockedUntil && record.createdAt <= windowStart) {
    await prisma.loginAttempt.deleteMany({ where: { key, lockedUntil: null, createdAt: { lte: windowStart } } });
    return { allowed: true, remainingAttempts: maxAttempts };
  }

  // If currently locked out
  if (record.lockedUntil && record.lockedUntil > now) {
    const minutesRemaining = Math.ceil((record.lockedUntil.getTime() - now.getTime()) / 60000);
    return {
      allowed: false,
      remainingAttempts: 0,
      lockedUntil: record.lockedUntil,
      message: `Account or IP temporarily locked due to consecutive failed attempts. Please try again in ${minutesRemaining} minute${minutesRemaining === 1 ? '' : 's'}.`,
    };
  }

  // If lockout has passed, atomically reset expired record
  if (record.lockedUntil && record.lockedUntil <= now) {
    await prisma.loginAttempt.deleteMany({
      where: { key, lockedUntil: { lte: now } },
    });
    return { allowed: true, remainingAttempts: maxAttempts };
  }

  const remaining = Math.max(0, maxAttempts - record.attempts);
  return {
    allowed: remaining > 0,
    remainingAttempts: remaining,
  };
}

/**
 * Atomically records a failed/rate-limited attempt for the given key and enforces lockout upon reaching the threshold.
 */
export async function recordFailedAttempt(key: string, options?: RateLimitOptions, db: Prisma.TransactionClient = prisma): Promise<RateLimitResult> {
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const lockoutMinutes = options?.lockoutMinutes ?? DEFAULT_LOCKOUT_MINUTES;
  const now = new Date();

  // Clear any previously expired lockout atomically before counting
  await db.loginAttempt.deleteMany({
    where: { key, lockedUntil: { lte: now } },
  });

  let updated;
  try {
    updated = await db.loginAttempt.upsert({
      where: { key },
      create: {
        key,
        attempts: 1,
        lockedUntil: maxAttempts <= 1 ? new Date(now.getTime() + lockoutMinutes * 60 * 1000) : null,
      },
      update: {
        attempts: { increment: 1 },
      },
    });
  } catch (err: any) {
    // Handle concurrent create race (P2002) by falling back to atomic increment update
    if (err?.code === 'P2002') {
      updated = await db.loginAttempt.update({
        where: { key },
        data: { attempts: { increment: 1 } },
      });
    } else {
      throw err;
    }
  }

  if (updated.attempts >= maxAttempts) {
    const lockedUntil =
      updated.lockedUntil && updated.lockedUntil > now
        ? updated.lockedUntil
        : new Date(now.getTime() + lockoutMinutes * 60 * 1000);

    await db.loginAttempt.updateMany({
      where: {
        key,
        attempts: { gte: maxAttempts },
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
      data: { lockedUntil },
    });

    return {
      allowed: false,
      overBudget: updated.attempts > maxAttempts,
      remainingAttempts: 0,
      lockedUntil,
      message: `Too many failed login attempts. Temporarily locked out for ${lockoutMinutes} minutes.`,
    };
  }

  const remaining = Math.max(0, maxAttempts - updated.attempts);
  return {
    allowed: true,
    remainingAttempts: remaining,
    message: `Invalid credentials. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before temporary lockout.`,
  };
}

/**
 * Clears failed login attempts upon successful authentication.
 */
export async function clearFailedAttempts(key: string): Promise<void> {
  try {
    await prisma.loginAttempt.deleteMany({
      where: { key },
    });
  } catch {
    console.error('Failed to clear login attempts');
  }
}
