import { prisma } from './prisma';
import crypto from 'crypto';

function hashOtp(otp: string): string {
  return crypto.createHash('sha256').update(otp.trim()).digest('hex');
}

export async function generateAndSendOtp(target: string): Promise<{ success: boolean; message: string; devOtp?: string }> {
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

  // Rate Limiting Check: Max 3 OTP requests per 10 mins
  const recentRequestsCount = await prisma.otpStore.count({
    where: {
      target,
      createdAt: { gte: tenMinutesAgo },
    },
  });

  if (recentRequestsCount >= 3) {
    return {
      success: false,
      message: 'Too many OTP requests. Please wait 10 minutes before requesting a new code.',
    };
  }

  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins expiry

  // Store in database with hash
  await prisma.otpStore.create({
    data: {
      target,
      otpHash,
      expiresAt,
    },
  });

  console.log(`[OTP SERVICE] Sent OTP ${otp} to ${target} (Expires in 5m)`);

  const isDevMode = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  return {
    success: true,
    message: `Verification code sent to registered contact for ${target}`,
    devOtp: isDevMode ? otp : undefined,
  };
}

export async function verifyOtp(target: string, inputOtp: string): Promise<{ success: boolean; message: string }> {
  const isDevMode = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  // Demo bypass code for dev testing if enabled
  if (isDevMode && inputOtp === '123456') {
    await prisma.otpStore.deleteMany({ where: { target } });
    return { success: true, message: 'OTP verified successfully (Dev mode bypass)' };
  }

  const inputHash = hashOtp(inputOtp);

  const record = await prisma.otpStore.findFirst({
    where: {
      target,
      expiresAt: { gte: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    return { success: false, message: 'OTP code has expired or is invalid. Please request a new code.' };
  }

  if (record.otpHash !== inputHash) {
    return { success: false, message: 'Incorrect OTP code. Please check and try again.' };
  }

  // Delete used OTP
  await prisma.otpStore.deleteMany({ where: { target } });

  return { success: true, message: 'OTP verified successfully' };
}
