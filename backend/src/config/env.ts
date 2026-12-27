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
  GEEZSMS_TOKEN: z.string().trim().optional().default(''),
  GEEZSMS_SHORTCODE_ID: z.string().trim().optional().default(''),
  GEEZSMS_SENDER_ID: z.string().trim().optional().default(''),
  ADDISPAY_MODE: z.enum(['sandbox_mock', 'live']).default('sandbox_mock'),
  ADDISPAY_PAYOUT_ENABLED: z.string().optional().default('false'),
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
