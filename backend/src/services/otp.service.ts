import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { getEnv } from '../config/env.js';
import { EmailOtp, type OtpPurpose } from '../models/EmailOtp.js';
import { OtpQuota } from '../models/OtpQuota.js';
import { AppError, BadRequestError } from '../utils/errors.js';

export const MAX_OTPS_PER_USER = 2;
export const OTP_QUOTA_WINDOW_MS = 60 * 60 * 1000; // 1 hour
export const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
export const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_OTP_VERIFY_ATTEMPTS = 5;

function hashOtp(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function constantTimeHashEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function dispatchBrevoOtpEmail(params: {
  toEmail: string;
  code: string;
  purpose: OtpPurpose;
}): Promise<{ delivered: boolean }> {
  const env = getEnv();
  if (!env.BREVO_API_KEY) {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        'Email verification service (BREVO_API_KEY) is not configured',
        503,
        'EMAIL_SERVICE_UNCONFIGURED',
      );
    }
    console.info(`[BILLPRO DEV OTP] ${params.purpose} OTP for ${params.toEmail}: ${params.code}`);
    return { delivered: false };
  }

  const purposeLabel =
    params.purpose === 'register'
      ? 'Verify your email to create your BillPro account'
      : params.purpose === 'reset_password'
        ? 'Reset your BillPro password'
        : 'Sign in to your BillPro workspace';

  let res: globalThis.Response;
  try {
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: {
          name: env.BREVO_SENDER_NAME,
          email: env.BREVO_SENDER_EMAIL,
        },
        to: [{ email: params.toEmail }],
        subject: `${params.code} is your BillPro verification code`,
        htmlContent: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#F8F7FC;border-radius:16px;">
            <div style="background:#FFFFFF;padding:28px;border-radius:16px;border:1px solid #EAE7F5;">
              <h2 style="margin:0 0 8px;color:#191827;font-size:20px;">BILLPRO Verification</h2>
              <p style="margin:0 0 20px;color:#52506A;font-size:14px;">${purposeLabel}</p>
              <div style="background:#F5F3FF;border:1px dashed #7C3AED;border-radius:12px;padding:16px;text-align:center;margin-bottom:20px;">
                <span style="font-family:monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#5B21B6;">${params.code}</span>
              </div>
              <p style="margin:0;color:#77758A;font-size:12px;">This code expires in 10 minutes. Never share it with anyone.</p>
            </div>
          </div>
        `,
      }),
    });
  } catch (err) {
    throw new AppError(
      `Unable to reach Brevo email service: ${err instanceof Error ? err.message : 'Network error'}`,
      502,
      'EMAIL_DELIVERY_FAILED',
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => 'Brevo API error');
    throw new AppError(
      `Failed to send verification email via Brevo (${res.status}): ${errText}`,
      502,
      'EMAIL_DELIVERY_FAILED',
    );
  }

  return { delivered: true };
}

export async function sendEmailOtp(params: { email: string; purpose: OtpPurpose }) {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      'Database is still connecting. Please try again in a moment.',
      503,
      'DATABASE_UNAVAILABLE',
    );
  }

  const email = params.email.trim().toLowerCase();
  const now = new Date();

  const existingQuota = await OtpQuota.findOne({ email });
  if (existingQuota && existingQuota.expiresAt > now) {
    if (existingQuota.usedCount >= MAX_OTPS_PER_USER) {
      throw new AppError(
        `Maximum ${MAX_OTPS_PER_USER} OTPs allowed per user. Please try again later.`,
        429,
        'OTP_LIMIT_EXCEEDED',
      );
    }
    const elapsedMs = now.getTime() - existingQuota.lastSentAt.getTime();
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      throw new AppError(
        `Please wait ${waitSec}s before requesting another OTP.`,
        429,
        'OTP_COOLDOWN',
      );
    }
  } else if (existingQuota && existingQuota.expiresAt <= now) {
    await OtpQuota.deleteOne({ _id: existingQuota._id });
  }

  // Atomically reserve 1 OTP slot (max 2 per user window)
  const quota = await OtpQuota.findOneAndUpdate(
    { email, usedCount: { $lt: MAX_OTPS_PER_USER } },
    {
      $inc: { usedCount: 1 },
      $set: { lastSentAt: now },
      $setOnInsert: { expiresAt: new Date(now.getTime() + OTP_QUOTA_WINDOW_MS) },
    },
    { upsert: true, new: true },
  ).catch((err) => {
    if ((err as { code?: number })?.code === 11000) return null;
    throw err;
  });

  if (!quota) {
    throw new AppError(
      `Maximum ${MAX_OTPS_PER_USER} OTPs allowed per user. Please try again later.`,
      429,
      'OTP_LIMIT_EXCEEDED',
    );
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(code);

  // Invalidate previous unconsumed OTPs for same email + purpose
  await EmailOtp.updateMany(
    { email, purpose: params.purpose, consumedAt: null },
    { $set: { consumedAt: now } },
  );

  await EmailOtp.create({
    email,
    purpose: params.purpose,
    codeHash,
    expiresAt: new Date(now.getTime() + OTP_EXPIRY_MS),
  });

  try {
    const delivery = await dispatchBrevoOtpEmail({ toEmail: email, code, purpose: params.purpose });
    const env = getEnv();
    return {
      email,
      purpose: params.purpose,
      delivered: delivery.delivered,
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
      cooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      remainingOtps: Math.max(0, MAX_OTPS_PER_USER - quota.usedCount),
      ...(env.NODE_ENV !== 'production' && !delivery.delivered ? { devPreviewCode: code } : {}),
    };
  } catch (err) {
    // Refund quota slot if email provider failed
    await OtpQuota.updateOne({ _id: quota._id, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
    throw err;
  }
}

export async function verifyEmailOtp(params: {
  email: string;
  purpose: OtpPurpose;
  code: string;
}) {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      'Database is still connecting. Please try again in a moment.',
      503,
      'DATABASE_UNAVAILABLE',
    );
  }

  const email = params.email.trim().toLowerCase();
  const now = new Date();

  const otpDoc = await EmailOtp.findOne({
    email,
    purpose: params.purpose,
    consumedAt: null,
    expiresAt: { $gt: now },
  })
    .select('+codeHash')
    .sort({ createdAt: -1 });

  if (!otpDoc) {
    throw new BadRequestError('OTP is invalid or has expired');
  }

  if (otpDoc.attempts >= MAX_OTP_VERIFY_ATTEMPTS) {
    otpDoc.consumedAt = now;
    await otpDoc.save();
    throw new AppError(
      'Too many failed OTP attempts. Please request a new OTP.',
      429,
      'OTP_ATTEMPTS_EXCEEDED',
    );
  }

  const candidateHash = hashOtp(params.code.trim());
  const matches = constantTimeHashEquals(candidateHash, otpDoc.codeHash);
  if (!matches) {
    otpDoc.attempts += 1;
    await otpDoc.save();
    throw new BadRequestError('Invalid 6-digit OTP code');
  }

  otpDoc.consumedAt = now;
  await otpDoc.save();

  const env = getEnv();
  const verificationToken = jwt.sign(
    { type: 'email_otp', email, purpose: params.purpose },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' },
  );

  return {
    verified: true,
    email,
    purpose: params.purpose,
    verificationToken,
  };
}

export function assertOtpVerificationToken(
  token: string,
  expectedEmail: string,
  expectedPurpose: OtpPurpose,
): void {
  const env = getEnv();
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as {
      type?: string;
      email?: string;
      purpose?: string;
    };
    if (
      decoded.type !== 'email_otp' ||
      decoded.email !== expectedEmail.trim().toLowerCase() ||
      decoded.purpose !== expectedPurpose
    ) {
      throw new BadRequestError('Invalid email OTP verification token');
    }
  } catch {
    throw new BadRequestError('Email OTP verification token is invalid or expired');
  }
}
