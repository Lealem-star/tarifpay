import { OtpPurpose } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import { isGeezSmsConfigured, sendSingleSms } from './geezsms.service';

export const exposeDevOtp =
  env.ALLOW_DEV_OTP === 'true' ||
  (env.NODE_ENV !== 'production' && !isGeezSmsConfigured());

/**
 * Generates, hashes, persists, and delivers a 6-digit OTP code via GeezSMS.
 * `storagePhone` allows scoping passenger OTP records separately (e.g. `p:911000000`)
 * from driver records without altering the database schema.
 */
export async function issueOtp(
  smsPhone: string,
  purpose: OtpPurpose,
  storagePhone = smsPhone,
): Promise<string> {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const codeHash = await bcrypt.hash(code, 8);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await prisma.otpVerification.create({
    data: {
      phone: storagePhone,
      codeHash,
      purpose,
      expiresAt,
    },
  });

  if (isGeezSmsConfigured()) {
    const msg =
      purpose === OtpPurpose.PIN_RESET
        ? `Your TarifPay PIN reset code is: ${code}. It expires in 5 minutes.`
        : `Your TarifPay verification code is: ${code}. It expires in 5 minutes.`;
    try {
      await sendSingleSms({ phone: smsPhone, msg });
    } catch (err) {
      if (env.ALLOW_DEV_OTP !== 'true') {
        throw err;
      }
      console.warn(
        `[OTP:${purpose}] GeezSMS failed, falling back to devOtp for +251${smsPhone}:`,
        err instanceof Error ? err.message : err,
      );
    }
  } else if (env.NODE_ENV !== 'production') {
    console.log(`[OTP:${purpose}] +251${smsPhone} -> ${code}`);
  }
  return code;
}

/**
 * Validates the latest unconsumed OTP for `storagePhone` and enforces 5-attempt lockout.
 */
export async function verifyLatestOtp(
  storagePhone: string,
  purpose: OtpPurpose,
  code: string,
): Promise<void> {
  const record = await prisma.otpVerification.findFirst({
    where: {
      phone: storagePhone,
      purpose,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    throw new HttpError(400, 'Verification code expired or not found.');
  }

  if (record.attempts >= 5) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    throw new HttpError(429, 'Too many invalid OTP attempts. Request a new code.');
  }

  const valid = await bcrypt.compare(code, record.codeHash);
  if (!valid) {
    const nextAttempts = record.attempts + 1;
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: {
        attempts: nextAttempts,
        ...(nextAttempts >= 5 ? { consumedAt: new Date() } : {}),
      },
    });
    throw new HttpError(
      400,
      nextAttempts >= 5
        ? 'Too many invalid OTP attempts. Request a new code.'
        : 'Invalid verification code.',
    );
  }

  await prisma.otpVerification.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });
}
