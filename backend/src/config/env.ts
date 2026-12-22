import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('*'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(8).default('dev-secret-change-before-production'),
  ALLOW_DEV_OTP: z.string().optional().default('false'),
  ADMIN_EMAIL: z.string().email().default('admin@tarifpay.com'),
  ADMIN_PASSWORD: z.string().min(6).default('admin123456'),
  GEEZSMS_TOKEN: z.string().trim().optional().default(''),
  GEEZSMS_SHORTCODE_ID: z.string().trim().optional().default(''),
  GEEZSMS_SENDER_ID: z.string().trim().optional().default(''),
  TELEBIRR_MODE: z.enum(['sandbox_mock', 'live']).default('sandbox_mock'),
  TELEBIRR_BASE_URL: z
    .string()
    .trim()
    .default('https://developerportal.ethiotelebirr.et:38443/apiaccess/payment/gateway'),
  TELEBIRR_FABRIC_APP_ID: z.string().trim().optional().default(''),
  TELEBIRR_APP_SECRET: z.string().trim().optional().default(''),
  TELEBIRR_MERCHANT_APP_ID: z.string().trim().optional().default(''),
  TELEBIRR_MERCHANT_CODE: z.string().trim().optional().default(''),
  TELEBIRR_PRIVATE_KEY: z.string().trim().optional().default(''),
  TELEBIRR_PUBLIC_KEY: z.string().trim().optional().default(''),
  TELEBIRR_NOTIFY_URL: z
    .string()
    .trim()
    .default('https://tarifpay.onrender.com/api/v1/telebirr/notify'),
  ADDISPAY_MODE: z.enum(['sandbox_mock', 'live']).default('sandbox_mock'),
  ADDISPAY_BASE_URL: z
    .string()
    .trim()
    .default('https://uat.api.addispay.et'),
  ADDISPAY_API_KEY: z.string().trim().optional().default(''),
  ADDISPAY_NOTIFY_URL: z
    .string()
    .trim()
    .default('https://tarifpay.onrender.com/api/v1/addispay/notify'),
  ADDISPAY_REDIRECT_URL: z
    .string()
    .trim()
    .default('https://tarifpay.onrender.com'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
