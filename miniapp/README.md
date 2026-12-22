# TarifPay · Telebirr H5 Mini App

React 19 + TypeScript + Vite 6 + Tailwind CSS v4 passenger application for **TarifPay**, packaged for both:

1. **Standard Web Hosting (`https://lekfel.com`)**
2. **Telebirr SuperApp H5 Mini App Container** via Ethio telecom **Macle DevSuite (`legacy` / `h5-macle` mode)**

Backend API: `https://tarifpay.onrender.com/api/v1` (or local `http://localhost:4000/api/v1` in dev).

---

## 1. Architecture & Files Added/Updated

- [vite.config.ts](./vite.config.ts) — configured with `base: './'` so assets resolve identically at `https://lekfel.com/` and inside an offline Macle H5 bundle (`app/index.html`).
- [project.config.json](./project.config.json) — Macle project descriptor (`compileType: "miniprogram"`, `setting.es5: true`) matching Macle DevSuite's `@macle/convertor` schema.
- [app-config.json](./app-config.json) — Macle H5 runtime descriptor (`"type": "legacy"`, `"entryPagePath": "index.html"`).
- [.macle.config.json](./.macle.config.json) — Macle H5 build descriptor (`buildType: 1`, `buildCmd: "npm run build"`, `buildDist: "dist"`, `entryPagePath: "index.html"`).
- [src/lib/telebirrBridge.ts](./src/lib/telebirrBridge.ts) — Runtime container detection (`macle_jsapi`, `macle_legacy_webview`, `browser`), `getTelebirrAuthCode()`, `startNativeTelebirrPay()`, `scanDriverQr()`, native loading/toast hooks, and sanitized diagnostics.
- [src/lib/api.ts](./src/lib/api.ts) — WebView-safe storage (`localStorage` → `sessionStorage` → memory fallback), HTTPS-only enforcement outside localhost, `15s` request timeouts, pending-order persistence, backend order verification polling (`GET /telebirr/orders/:merchOrderId`), and full English/Amharic strings.
- [src/components/PaymentSheet.tsx](./src/components/PaymentSheet.tsx) — Duplicate-submit prevention, backend settlement verification, `visibilitychange`/`pageshow` resume verification, and strict separation of `sandbox_mock` vs `live` behavior (never simulates real Telebirr payment in `live` mode).

---

## 2. Local Development & Build Commands

```powershell
cd C:\Users\1234\Desktop\Fermata\miniapp
npm install
npm run dev       # Starts Vite dev server at http://localhost:5174
npm run typecheck # Runs tsc --noEmit
npm run build     # Outputs production bundle to dist/
npm run preview   # Previews dist/ locally
```

Environment variables (see [.env.example](./.env.example)):

```env
VITE_API_BASE_URL=https://tarifpay.onrender.com/api/v1
```

In production builds (`npm run build`), the manual `"Local :4000"` API switcher is hidden by default (pass `?debugApi=1` only if needed for QA).

---

## 3. Macle DevSuite H5 Workflow (Preview, Convert & Package)

Macle DevSuite (`MacleTeam.macle-miniprogram-tools`) requires the **Mini App folder itself** to be the top-level IDE workspace folder (`workspaceFolders[0]`):

1. In Antigravity IDE / VS Code, open **`C:\Users\1234\Desktop\Fermata\miniapp`** directly (`File -> Open Folder...`).
2. Because `project.config.json`, `app-config.json` (`"type": "legacy"`), and `.macle.config.json` are at the root of `miniapp/`:
   - Click **`(M)`** on the Activity Bar → **Simulator** to run `npm run build`, bundle `dist/` + `app-config.json` + `project.config.json` into `~/.macle/target/compile/.../app/`, and launch the Macle offline simulator (`macle-simulator.exe`).
3. **Export Offline Package (`app.zip`) via Macle DevSuite**:
   - Use **`(M)` → Convertor** (`h5-macle`) or **`MiniProgram: Pack` / `Export Offline Package`**.
   - Note: If Macle Convertor reports a `buildDist` path error from the Extension Host working directory, select `With Build` (`npm run build`), browse `buildDist` to the absolute path `C:\Users\1234\Desktop\Fermata\miniapp\dist`, set entry page to `index.html`, and click **Confirm**. That generates the Macle `app.zip` offline package (`app/` containing `app-config.json`, `project.config.json`, `index.html`, `tarifpay_logo.png`, `assets/`).

---

## 4. WebView & Mobile Verification Matrix

Verify in all five environments before submission:

1. **Chrome Desktop** (`npm run preview`): Verify joining driver (`380058`), Bajaj/Taxi/Minibus/Bus seat maps, `"ጫፍ ወራጅ አለ"`, sandbox payment, profile edit, travel history, Coins, and `EN` ↔ `አማ` toggle.
2. **Chrome Mobile Responsive Mode (375×812 & 360×800)**: Verify safe-area spacing, horizontal fit (no overflow), bottom payment sheet scrolling, and touch targets.
3. **Android System WebView / Telebirr Container**: Verify relative `./assets/` loading, restricted storage fallback, `15s` timeout + Retry CTA on poor data, and return-from-overlay visibility verification.
4. **Macle H5 Convertor (`h5-macle`)**: Verify `dist/` + `app-config.json` (`type: "legacy"`) + `project.config.json` convert cleanly into `app/app-config.json` + `app.zip`.
5. **Macle Offline Simulator (`macle-simulator.exe`)**: Open `miniapp/` as root folder and launch Simulator; verify UI renders cleanly inside `h5Entry`. Note: Simulator mocks `getAuthCode` and `scanCode` locally; real `ma.startPay` execution must be verified on Ethio telecom's Telebirr SuperApp sandbox build.

---

## 5. Backend Integration Notes

- All Telebirr credentials (`TELEBIRR_FABRIC_APP_ID`, `TELEBIRR_APP_SECRET`, `TELEBIRR_MERCHANT_APP_ID`, `TELEBIRR_MERCHANT_CODE`, `TELEBIRR_PRIVATE_KEY`, `TELEBIRR_PUBLIC_KEY`) remain **exclusively on the Node.js backend** (`backend/`).
- Endpoints used by the H5 Mini App:
  - `POST /api/v1/telebirr/auth` — exchanges `authCode` for passenger JWT.
  - `GET /api/v1/passenger/driver/:code` — fetches verified driver, active route, and seat map.
  - `POST /api/v1/telebirr/pre-order` — creates pending `PaymentOrder` and signed `rawRequest`.
  - `POST /api/v1/telebirr/notify` — Telebirr server-to-server RSA-verified webhook settling the trip & seat.
  - `GET /api/v1/telebirr/orders/:merchOrderId` — canonical payment status verification (`PENDING` / `PAID` / `FAILED`).
  - `POST /api/v1/passenger/next-stop` — triggers `"ጫፍ ወራጅ አለ"` SSE announcement on the driver app.
  - `GET` / `PATCH /api/v1/passenger/me` — passenger profile, travel history, and TarifPay Coins.
- `POST /api/v1/telebirr/sandbox-confirm` is strictly gated by `TELEBIRR_MODE=live` on the backend (`403` when `live`).

---

## 6. Credentials, Approvals & Real Sandbox Testing Dependencies

### Required Business & Developer Credentials (Ethio telecom)
- Ethiopian Business Trade License, TIN, and registered Telebirr Merchant Short Code (`TELEBIRR_MERCHANT_CODE`)
- Ethio telecom Developer Portal account (`TELEBIRR_FABRIC_APP_ID` / `X-APP-Key`, `TELEBIRR_APP_SECRET`, `TELEBIRR_MERCHANT_APP_ID`)
- Merchant RSA key pair (`TELEBIRR_PRIVATE_KEY` for signing requests; `TELEBIRR_PUBLIC_KEY` from Ethio telecom for webhook signature verification)
- Backend HTTPS domain/IP whitelisting with Ethio telecom for:
  - `https://tarifpay.onrender.com/api/v1/telebirr/notify`
  - `https://lekfel.com` (if H5 online URL mode is enabled)
- **INSA Security Audit Clearance** (see root `INSA_CHECKLIST.md`)

### Features Requiring Real Telebirr SuperApp Sandbox Testing
Cannot be verified end-to-end in a standard browser or offline Macle Simulator alone:
1. Real `ma.getAuthCode({ scopes: ['auth_user'] })` token exchange against `POST /payment/v1/auth/authToken` on Telebirr sandbox.
2. Live H5 JS-SDK injection (`ma.startPay({ rawRequest })`) vs exact Ethio telecom Telebirr H5 JS-SDK script version bundled by your partner onboarding kit.
3. Real `POST /api/v1/telebirr/notify` webhook delivery from Telebirr gateway → `GET /api/v1/telebirr/orders/:merchOrderId` → live driver SSE update.
4. Hardware camera QR scanning (`ma.scanCode`) on Android/iOS Telebirr SuperApp builds.

---

## 7. Deployment & Commissioning Checklist

- [ ] Set `TELEBIRR_MODE=live` and configure all Telebirr RSA/Fabric env vars on Render (`backend/`).
- [ ] Verify `CORS_ORIGIN` on backend includes `https://lekfel.com` (and any Telebirr H5 container origin).
- [ ] Build `miniapp` with `VITE_API_BASE_URL=https://tarifpay.onrender.com/api/v1` and deploy `dist/` to `https://lekfel.com`.
- [ ] Package H5 `app.zip` via Macle DevSuite (`h5-macle`) and verify relative `./assets/` paths work inside `app/`.
- [ ] Verify `GET https://tarifpay.onrender.com/api/v1/telebirr/orders/<testId>` and live `/notify` RSA signature verification in Telebirr Sandbox.
- [ ] Complete INSA security audit (`INSA_CHECKLIST.md`) and submit final H5 package/URL for Ethio telecom commissioning review.
