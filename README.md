# TarifPay

Full-stack **TarifPay** platform:

- `backend/` — Node.js + TypeScript + Express + Prisma ORM (MySQL / TiDB)
  - `src/routes/auth.routes.ts` — `/api/v1/auth` (`signup`, `verify`, `resend-otp`, `login`, `forgot-pin`, `reset-pin`)
  - `src/routes/driver.routes.ts` — `/api/v1/driver` (`me`, `profile`, `pin`, `settings`, `performance`, `events`, `DELETE /`)
  - `src/routes/routes.routes.ts` — `/api/v1/routes` (CRUD, `activate`, `swap`)
  - `src/routes/trips.routes.ts` — `/api/v1/trips` (`start`, `active/finish`, `active/reset`, `active/pay`)
  - `src/routes/wallet.routes.ts` — `/api/v1/wallet` (`GET /`, `withdraw`)
  - `src/routes/addispay.routes.ts` — `/api/v1/addispay` (`pre-order`, `notify`, `orders/:merchOrderId`, `sandbox-confirm`)
  - `src/routes/telebirr.routes.ts` — `/api/v1/telebirr` (`auth`, `pre-order`, `notify`, `orders/:merchOrderId`, `sandbox-confirm`)
  - `src/routes/passenger.routes.ts` — `/api/v1/passenger` (`auth/login`, `driver/:code`, `next-stop`, `me`, `delete-account-request`)
  - `src/routes/admin.routes.ts` — `/api/v1/admin`
- `mobile/` — Flutter driver application (`TarifPay`)
  - `lib/features/auth/` — App permissions, Login (+ Forgot PIN), Sign up, and 6-digit OTP verification
  - `lib/features/dashboard/` — Volume alert & diagnostic modal, route swap/edit fare, live seat map + Basic custom amount mode, live SSE sync + TTS voice announcements, and Performance sheet
  - `lib/features/wallet/` — TarifPay account card, balance visibility toggle, withdrawal sheet, and transaction history
  - `lib/features/routes/` — Create routes with mid-route stops, activate, edit, and delete routes
  - `lib/features/profile/` — Driver ID card, Telebirr QR poster sheet, edit profile, change PIN, payment mode/offline/notification/theme settings, statistics, logout, and delete account
- `client/` — Unified React 19 + Vite 6 + Tailwind CSS v4 web application combining:
  - `#/home` — TarifPay landing page (`https://lekfel.com/#/home`)
  - `#/login` — Passenger Phone + OTP authentication (browser/QR scan flow)
  - `#/app` — Passenger Telebirr H5 Mini App & web ride/payment experience (`h5-macle` compatible)
  - `#/admin@tarif` — TarifPay Admin Console (Overview, Drivers, Trips, Transactions, Routes)

## Running Locally

### 1. Start the Backend (TiDB Cloud)

```powershell
cd backend
npm install
npm run prisma:generate
npm run prisma:push
npm run dev
```

### 2. Start the Flutter Driver App

```powershell
cd mobile
flutter pub get
flutter run
```

To override the API endpoint:

```powershell
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000/api/v1
```
