# Lekfel Driver

Full-stack **Lekfel Driver** mobile app (Flutter) and backend (Node.js + Express + Prisma ORM + TiDB / MySQL), implemented from [Lekfel Driver App.html](Lekfel%20Driver%20App.html).

## Project Structure

- `backend/` — Node.js + TypeScript + Express + Prisma ORM (MySQL / TiDB)
  - `prisma/schema.prisma` — `Driver`, `OtpVerification`, `Route`, `MidRouteStop`, `Trip`, `Transaction`
  - `src/routes/auth.routes.ts` — `/api/v1/auth` (`signup`, `verify`, `resend-otp`, `login`, `forgot-pin`, `reset-pin`)
  - `src/routes/driver.routes.ts` — `/api/v1/driver` (`me`, `profile`, `pin`, `settings`, `performance`, `DELETE /`)
  - `src/routes/routes.routes.ts` — `/api/v1/routes` (CRUD, `activate`, `swap`)
  - `src/routes/trips.routes.ts` — `/api/v1/trips` (`start`, `active/finish`, `active/reset`, `active/pay`)
  - `src/routes/wallet.routes.ts` — `/api/v1/wallet` (`GET /`, `withdraw`)
- `mobile/` — Flutter application (`lekfel_driver`)
  - `lib/core/` — API client, models, state controller (`SharedPreferences` JWT persistence), light/dark themes, English/Amharic strings, and shared painters (`VanBrandIcon`, `DeterministicQrMatrix`)
  - `lib/features/auth/` — App permissions, Login (+ Forgot PIN), Sign up, and 6-digit OTP verification
  - `lib/features/dashboard/` — Volume alert & diagnostic modal, route swap/edit fare, live 5-seat van map + Basic custom amount mode, and Performance sheet (daily/weekly ring & Top 10 leaderboard)
  - `lib/features/wallet/` — Lekfel account card, balance visibility toggle, withdrawal sheet, and transaction history
  - `lib/features/routes/` — Create routes with mid-route stops, activate, edit, and delete routes
  - `lib/features/profile/` — Driver ID card, telebirr QR poster sheet, edit profile, change PIN, payment mode/offline/notification/theme settings, statistics, logout, and delete account

## Running Locally

### 1. Start the Backend (TiDB Cloud)

```powershell
cd backend
npm install
npm run prisma:generate
npm run prisma:push
npm run dev
```

### 2. Start the Flutter App

```powershell
cd mobile
flutter pub get
flutter run
```

To override the API endpoint (defaults to `http://10.0.2.2:4000/api/v1` on Android, `http://localhost:4000/api/v1` elsewhere):

```powershell
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000/api/v1
```
