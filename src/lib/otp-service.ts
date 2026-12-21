import { prisma } from './prisma';
import { logger } from './logger';
import { checkRateLimit, recordFailedAttempt } from './rate-limit';
import crypto from 'crypto';

const MAX_VERIFY_ATTEMPTS = 5;
const MAX_OTP_SEND_REQUESTS = 3;
const OTP_SEND_WINDOW_MINUTES = 10;

function hashOtp(otp: string): string {
  return crypto.createHash('sha256').update(otp.trim()).digest('hex');
}

/**
 * Checks if demo bypass is permitted.
 * Strict fail-closed design: NEVER enabled in production under any circumstances.
 */
export function isDemoBypassEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  return process.env.ENABLE_DEV_DEMO_BYPASS === 'true';
}

/**
 * Generates a cryptographically secure 6-digit OTP and saves its hash in the database.
 * Never logs or exposes raw OTP in production.
 */
export async function generateAndSendOtp(target: string): Promise<{ success: boolean; message: string; rawOtp?: string; devOtp?: string }> {
  const cleanTarget = target.trim();
  const rateLimitKey = `otp-send:${cleanTarget}`;
  const rateCheck = await checkRateLimit(rateLimitKey, {
    maxAttempts: MAX_OTP_SEND_REQUESTS,
    lockoutMinutes: OTP_SEND_WINDOW_MINUTES,
  });

  if (!rateCheck.allowed) {
    return {
      success: false,
      message: 'Too many OTP requests. Please wait 10 minutes before requesting a new code.',
    };
  }

  const tenMinutesAgo = new Date(Date.now() - OTP_SEND_WINDOW_MINUTES * 60 * 1000);

  // Also check otpStore count as defense-in-depth
  const recentRequestsCount = await prisma.otpStore.count({
    where: {
      target: cleanTarget,
      createdAt: { gte: tenMinutesAgo },
    },
  });

  if (recentRequestsCount >= MAX_OTP_SEND_REQUESTS) {
    return {
      success: false,
      message: 'Too many OTP requests. Please wait 10 minutes before requesting a new code.',
    };
  }

  // Record send quota atomically (persists even after OTP consumption/deletion)
  await recordFailedAttempt(rateLimitKey, {
    maxAttempts: MAX_OTP_SEND_REQUESTS,
    lockoutMinutes: OTP_SEND_WINDOW_MINUTES,
  });

  // Cryptographically secure 6-digit OTP
  const otp = crypto.randomInt(100000, 1000000).toString();
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins expiry

  // Invalidate prior unused OTPs for this target so only one code is active
  await prisma.otpStore.deleteMany({ where: { target: cleanTarget } });

  // Store in database with hash and zero attempts
  await prisma.otpStore.create({
    data: {
      target: cleanTarget,
      otpHash,
      attempts: 0,
      expiresAt,
    },
  });

  // Never log raw OTP in production or server logs
  logger.info(`[OTP SERVICE] Generated OTP for target: ${cleanTarget} (Expires in 5m)`);

  return {
    success: true,
    message: 'Verification code generated.',
    rawOtp: otp, // Internal raw OTP for email dispatch
    devOtp: isDemoBypassEnabled() ? otp : undefined,
  };
}

/**
 * Verifies the 6-digit OTP against the stored hash.
 * Atomically reserves an attempt BEFORE comparing to prevent concurrent brute-force,
 * and enforces a strict maximum of 5 attempts before invalidating the OTP.
 */
export async function verifyOtp(target: string, inputOtp: string): Promise<{ success: boolean; message: string }> {
  const cleanTarget = target.trim();

  // Demo bypass strictly restricted to local development when explicit flag is on
  if (isDemoBypassEnabled() && inputOtp === '123456') {
    await prisma.otpStore.deleteMany({ where: { target: cleanTarget } });
    return { success: true, message: 'OTP verified successfully (Dev mode bypass)' };
  }

  const now = new Date();
  const record = await prisma.otpStore.findFirst({
    where: {
      target: cleanTarget,
      expiresAt: { gte: now },
      attempts: { lt: MAX_VERIFY_ATTEMPTS },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    return { success: false, message: 'OTP code has expired or is invalid. Please request a new code.' };
  }

  // Reserve an attempt atomically BEFORE comparing hashes
  const reserved = await prisma.otpStore.updateMany({
    where: {
      id: record.id,
      attempts: { lt: MAX_VERIFY_ATTEMPTS },
      expiresAt: { gte: now },
    },
    data: { attempts: { increment: 1 } },
  });

  if (reserved.count !== 1) {
    return { success: false, message: 'OTP code has expired or is invalid. Please request a new code.' };
  }

  const inputHash = hashOtp(inputOtp);

  // Constant-time buffer comparison to prevent timing attacks
  const recordBuf = Buffer.from(record.otpHash, 'hex');
  const inputBuf = Buffer.from(inputHash, 'hex');
  const isMatch = recordBuf.length === inputBuf.length && crypto.timingSafeEqual(recordBuf, inputBuf);

  if (!isMatch) {
    const newAttempts = record.attempts + 1;

    if (newAttempts >= MAX_VERIFY_ATTEMPTS) {
      await prisma.otpStore.deleteMany({ where: { id: record.id } });
      return {
        success: false,
        message: 'Too many incorrect attempts. This verification code has been invalidated. Please request a new code.',
      };
    }

    const attemptsRemaining = MAX_VERIFY_ATTEMPTS - newAttempts;
    return {
      success: false,
      message: `Incorrect verification code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`,
    };
  }

  // Atomically consume the matched OTP so concurrent requests cannot reuse it
  const consumed = await prisma.otpStore.deleteMany({ where: { id: record.id } });
  if (consumed.count !== 1) {
    return { success: false, message: 'OTP code has expired or is invalid. Please request a new code.' };
  }

  await prisma.otpStore.deleteMany({ where: { target: cleanTarget } });

  return { success: true, message: 'OTP verified successfully' };
}
