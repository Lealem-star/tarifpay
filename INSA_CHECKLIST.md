# TarifPay INSA & Production Readiness Checklist

Reference for preparing **TarifPay** (`backend/`, `miniapp/`, `admin/`, `mobile/`) for **Ethio telecom Telebirr SuperApp Sandbox/Production** and **INSA** cybersecurity review.

## 1. Automated Controls Already Built Into `backend/`

| Control | Implementation | Files |
|---|---|---|
| Security HTTP Headers & HSTS | `helmet()` + `x-powered-by` disabled + `trust proxy` | [app.ts](backend/src/app.ts) |
| Payload Size Limit | JSON body capped at `64kb` | [app.ts](backend/src/app.ts) |
| API & Auth Rate Limiting | `120 req/min` global API limit; `20 req/15min` strict limit on login, signup, OTP, PIN reset, admin login | [rateLimit.ts](backend/src/middleware/rateLimit.ts) |
| OTP Brute-Force Lockout | Max `5` failed OTP verification attempts before invalidating the OTP | [schema.prisma](backend/prisma/schema.prisma), [auth.routes.ts](backend/src/routes/auth.routes.ts) |
| PIN & OTP Hashing | `bcryptjs` salted hashes (`Driver.pinHash`, `OtpVerification.codeHash`) | [auth.routes.ts](backend/src/routes/auth.routes.ts) |
| Telebirr RSA-SHA256 Signing & Webhook Verification | Server-side `SHA256WithRSA` signing (`TELEBIRR_PRIVATE_KEY`) + webhook signature verification (`TELEBIRR_PUBLIC_KEY`) | [telebirr.service.ts](backend/src/services/telebirr.service.ts) |
| Idempotent Payment Settlement | Unique `PaymentOrder.merchOrderId` + atomic TiDB `$transaction` guard (`status === 'PAID'`) | [paymentSettlement.service.ts](backend/src/services/paymentSettlement.service.ts) |
| Security Audit Trail | `AuditLog` table in TiDB logging logins, failures, PIN resets, and Telebirr webhook settlements | [auditLog.service.ts](backend/src/services/auditLog.service.ts) |
| TiDB Transport Encryption | `sslaccept=strict` TLS connection required to TiDB Cloud | [backend/.env.example](backend/.env.example) |

## 2. Live Readiness Endpoint

Query `GET /api/v1/admin/security-checklist` (with Admin JWT) to verify all configuration checks in real time.

## 3. Pre-Audit Production Configuration Changes Required

Before submitting to **Ethio telecom** and **INSA**:

1. **Dedicated Hosting & Static IP / Custom Domain**
   - Upgrade from Render Free Tier to an always-on instance (or VPS / cloud host) with a **static outbound IP** for Ethio telecom whitelisting and a dedicated HTTPS domain (e.g. `https://api.tarifpay.com`).
2. **Rotate & Harden Environment Secrets**
   - Set `NODE_ENV=production`.
   - Generate a random 64-char `JWT_SECRET`.
   - Change `ADMIN_PASSWORD` from the default to a strong 16+ char secret (and consider moving Admin accounts into a hashed DB table with MFA).
   - Set `CORS_ORIGIN` to the exact Admin & Mini App origins instead of `*` (e.g. `https://admin.tarifpay.com,https://miniapp.tarifpay.com`).
   - Set `ALLOW_DEV_OTP=false` once Ethio Telecom approves your GeezSMS sender ID (`1291`).
3. **Telebirr Live / Sandbox Credentials**
   - Set `TELEBIRR_MODE=live` and configure `TELEBIRR_FABRIC_APP_ID`, `TELEBIRR_APP_SECRET`, `TELEBIRR_MERCHANT_APP_ID`, `TELEBIRR_MERCHANT_CODE`, `TELEBIRR_PRIVATE_KEY`, `TELEBIRR_PUBLIC_KEY`, and `TELEBIRR_NOTIFY_URL`.
   - Ensure `POST /api/v1/telebirr/sandbox-confirm` remains disabled (`403` automatically enforced when `TELEBIRR_MODE=live`).
4. **Driver App Release Signing**
   - Replace the debug signing config in [build.gradle.kts](mobile/android/app/build.gradle.kts) with a proper release keystore (`key.properties`) before distributing publicly.
