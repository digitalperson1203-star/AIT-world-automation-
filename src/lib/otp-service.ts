import { prisma } from './prisma';
import { checkRateLimit, recordFailedAttempt } from './rate-limit';
import crypto from 'crypto';

const MAX_VERIFY_ATTEMPTS = 5;
const MAX_OTP_SEND_REQUESTS = 3;
const OTP_SEND_WINDOW_MINUTES = 10;

function hashOtp(otp: string): string {
  return crypto.createHash('sha256').update(otp.trim()).digest('hex');
}

// Server-only delivery data. Never serialize this result in a route response.
export async function generateAndSendOtp(target: string): Promise<{ success: boolean; message: string; rawOtp?: string; recordId?: string }> {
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

  // Cryptographically secure 6-digit OTP
  const otp = crypto.randomInt(100000, 1000000).toString();
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins expiry

  const record = await prisma.$transaction(async tx => {
    // Serialize issuance across server processes, including the first request.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${rateLimitKey}))`;
    const quota = await recordFailedAttempt(rateLimitKey, {
      maxAttempts: MAX_OTP_SEND_REQUESTS,
      lockoutMinutes: OTP_SEND_WINDOW_MINUTES,
    }, tx);
    if (quota.overBudget) return null;
    await tx.otpStore.deleteMany({ where: { target: cleanTarget } });
    return tx.otpStore.create({ data: { target: cleanTarget, otpHash, attempts: 0, expiresAt } });
  });
  if (!record) return { success: false, message: 'Too many OTP requests. Please try again later.' };

  return {
    success: true,
    message: 'Verification code generated.',
    rawOtp: otp, // Internal raw OTP for email dispatch
    recordId: record.id,
  };
}

/**
 * Verifies the 6-digit OTP against the stored hash.
 * Atomically reserves an attempt BEFORE comparing to prevent concurrent brute-force,
 * and enforces a strict maximum of 5 attempts before invalidating the OTP.
 */
export function closureTarget(ticket: { id: string; updatedAt: Date }) {
  return 'closure:' + ticket.id + ':' + ticket.updatedAt.getTime();
}

export async function verifyOtp(target: string, inputOtp: string, db: Pick<typeof prisma, 'otpStore'> = prisma): Promise<{ success: boolean; message: string }> {
  const cleanTarget = target.trim();

  const now = new Date();
  const record = await db.otpStore.findFirst({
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
  const reserved = await db.otpStore.updateMany({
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
      await db.otpStore.deleteMany({ where: { id: record.id } });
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
  const consumed = await db.otpStore.deleteMany({ where: { id: record.id } });
  if (consumed.count !== 1) {
    return { success: false, message: 'OTP code has expired or is invalid. Please request a new code.' };
  }

  return { success: true, message: 'OTP verified successfully' };
}
