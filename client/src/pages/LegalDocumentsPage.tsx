import { ArrowLeft } from 'lucide-react';

export type LegalTab = 'terms' | 'privacy';

interface LegalDocumentsPageProps {
  tab: LegalTab;
  onSelectTab: (tab: LegalTab) => void;
  onGoHome: () => void;
}

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="border-l-[3px] border-[#FDB82B] pl-3 text-xs font-extrabold tracking-wider text-slate-900 uppercase">
      {children}
    </h2>
  );
}

export function LegalDocumentsPage({
  tab,
  onSelectTab,
  onGoHome,
}: LegalDocumentsPageProps) {
  return (
    <div className="min-h-screen bg-slate-100">
      <div className="mx-auto min-h-screen max-w-xl bg-white shadow-xs">
        {/* Top Header */}
        <div className="flex items-center gap-3 px-6 pt-5 pb-4">
          <button
            type="button"
            onClick={onGoHome}
            className="rounded-lg p-1.5 text-slate-800 transition hover:bg-slate-100"
            aria-label="Back to Home"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="font-display text-lg font-bold text-slate-900">
            Legal Documents
          </h1>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 px-6">
          <button
            type="button"
            onClick={() => onSelectTab('terms')}
            className={`border-b-2 pb-3 text-sm font-semibold transition ${
              tab === 'terms'
                ? 'border-[#FDB82B] text-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Terms &amp; Conditions
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('privacy')}
            className={`border-b-2 pb-3 text-sm font-semibold transition ${
              tab === 'privacy'
                ? 'border-[#FDB82B] text-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Privacy Policy
          </button>
        </div>

        {/* Content */}
        <div className="space-y-6 px-6 py-6 text-[13.5px] leading-relaxed text-slate-600">
          {tab === 'terms' && (
            <>
              <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Effective Date: May 31, 2026
              </div>

                <p>
                  These Terms &amp; Conditions constitute a legally binding
                  agreement between <strong className="text-slate-800">TarifPay</strong>{' '}
                  and any individual registering or using the service as a
                  Passenger or Driver. Continued use of the TarifPay mobile app,
                  In-App H5 Mini App, or web platform establishes agreement with
                  these terms.
                </p>

              <section className="space-y-3">
                <SectionHeading>2.1 Operational Scope</SectionHeading>
                <p>
                  <strong className="font-semibold text-slate-800">
                    Fare &amp; Trip Coordination Software:
                  </strong>{' '}
                  TarifPay operates a digital fare settlement, live seat-status
                  tracking, and journey-coordination platform launching in Bahir
                  Dar and expanding across Ethiopia. TarifPay is{' '}
                  <strong className="font-semibold text-slate-800">not</strong> a
                  transport operator, ride-hailing company, or provider of
                  vehicles.
                </p>
                <p>
                  <strong className="font-semibold text-slate-800">
                    Independence from Transport:
                  </strong>{' '}
                  TarifPay does not employ drivers or operate vehicles. The
                  transport relationship exists solely as a direct agreement
                  between the Passenger and Driver. TarifPay disclaims liability
                  for arrival time, vehicle condition, safety, or personal
                  conduct associated with the ride.
                </p>
              </section>

              <section className="space-y-3">
                <SectionHeading>
                  2.2 Live Seat Map, Fare Payment &amp; Alerts
                </SectionHeading>
                <div className="rounded-xl border border-amber-200/80 bg-[#FFFDF0] p-4 text-slate-700">
                  When a Passenger scans a driver&apos;s seat-back QR sticker or
                  enters a 6-digit Driver ID, TarifPay displays the
                  driver&apos;s active route, fare, and live seat map (for
                  Bajaj, Meter Taxi, Minibus, or Bus) or custom-amount payment
                  view. Selecting an available seat, entering your phone number,
                  and completing payment via AddisPay marks that seat as paid
                  for the active trip.
                </div>
                <p>
                  <strong className="font-semibold text-slate-800">
                    Seat Payments:
                  </strong>{' '}
                  A seat is marked paid only after backend verification of the
                  AddisPay Merchant Gateway order or driver trip confirmation.
                  Paid fare records are credited directly to the driver&apos;s
                  TarifPay wallet.
                </p>
                <p>
                  <strong className="font-semibold text-slate-800">
                    Mid-Route Stops &amp; Next-Stop Alerts:
                  </strong>{' '}
                  Where configured by the driver, passengers may select a
                  mid-route stop fare and send a &ldquo;ጫፍ ወራጅ አለ&rdquo;
                  next-stop voice alert to the driver&apos;s active dashboard.
                </p>
                <p>
                  <strong className="font-semibold text-slate-800">
                    TarifPay Coin &amp; Live Accuracy:
                  </strong>{' '}
                  Verified fare payments award TarifPay Coins subject to
                  platform rules. Seat availability updates live; TarifPay is
                  not liable if another passenger completes payment for a seat
                  before your checkout settles.
                </p>
              </section>

              <section className="space-y-3">
                <SectionHeading>2.3 Prohibited Conduct</SectionHeading>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Fraudulent Payment Claims:
                    </strong>{' '}
                    Attempting to bypass AddisPay verification, replay payment
                    references, or mark seats as paid without valid settlement
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Identity, QR &amp; Device Exploitation:
                    </strong>{' '}
                    Tampering with driver QR stickers/codes, using stolen
                    phones, hijacked accounts, or automated tools to spam
                    &ldquo;ጫፍ ወራጅ አለ&rdquo; alerts or farm TarifPay Coins
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      System Disruption:
                    </strong>{' '}
                    Flooding OTP/API endpoints, unauthorized scraping, or
                    reverse-engineering TarifPay APIs
                  </li>
                </ul>
              </section>

              <section className="space-y-3">
                <SectionHeading>2.4 System Enforcement Rights</SectionHeading>
                <p>
                  TarifPay may, without prior warning, execute the following to
                  protect users and platform integrity:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Account &amp; Trip Suspension:
                    </strong>{' '}
                    Temporarily restrict Passenger or Driver access during an
                    abuse, payment, or payout investigation
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Record &amp; Coin Reversals:
                    </strong>{' '}
                    Reverse unverified seat updates, failed withdrawal records,
                    or fraudulently earned TarifPay Coins
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Account Termination:
                    </strong>{' '}
                    Permanently deactivate profiles tied to malicious or
                    fraudulent activity
                  </li>
                </ul>
              </section>

              <section className="space-y-3">
                <SectionHeading>
                  2.5 Disclaimers &amp; Liability Limitation
                </SectionHeading>
                <p>
                  The platform is provided &ldquo;as-is&rdquo;. TarifPay assumes
                  no liability for failed or delayed payments, SMS OTPs, or trip
                  updates caused by mobile network outages, AddisPay or SMS
                  gateway downtime, or force majeure events. TarifPay&apos;s total
                  aggregate liability for any platform malfunction is limited to
                  reconciling the affected payment or trip record where
                  reasonably possible.
                </p>
              </section>

              <section className="space-y-3 pb-4">
                <SectionHeading>
                  2.6 Governing Law &amp; Dispute Resolution
                </SectionHeading>
                <p>
                  These Terms are governed by the laws of the Federal Democratic
                  Republic of Ethiopia. Disputes that cannot be resolved through
                  good-faith mediation shall be submitted to the competent
                  courts in Ethiopia (including Bahir Dar and Addis Ababa).
                </p>
              </section>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Effective Date: May 31, 2026 · Updated: December 5, 2026
              </div>

              <p>
                TarifPay operates the TarifPay digital platform, providing
                real-time fare payment, seat-status tracking, and
                trip-coordination services connecting passengers with drivers.
                This Privacy Policy outlines how we collect, process, secure,
                and retain personal data in fulfillment of the Ethiopian
                Personal Data Protection Proclamation No. 1321/2024.
              </p>

              <div className="rounded-xl border border-amber-200/80 bg-[#FFFDF0] p-4 text-slate-700">
                <strong className="font-semibold text-slate-900">
                  Legal Core:
                </strong>{' '}
                TarifPay acts as a Data Controller for Passenger and Driver
                account profiles, and as a Data Processor for live trip, seat
                payment, wallet, and withdrawal records exchanged between
                passengers, drivers, and payment partners.
              </div>

              <section className="space-y-3">
                <SectionHeading>
                  1.1 Categories of Data Collected
                </SectionHeading>

                <div className="font-bold text-slate-800">Passenger Records</div>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Full name (when provided) and +251 mobile phone number
                    entered during AddisPay checkout or OTP sign-in
                  </li>
                  <li>
                    Journey &amp; payment activity: Driver IDs joined, seat
                    numbers or mid-route stops selected, AddisPay order
                    references, fare amounts, timestamps, &ldquo;ጫፍ ወራጅ
                    አለ&rdquo; alerts, and TarifPay Coin balance and history
                  </li>
                  <li>
                    Technical telemetry: IP address, browser or SuperApp runtime
                    details, and authentication tokens used for rate-limiting,
                    audit logs, and payment verification
                  </li>
                </ul>

                <div className="pt-1 font-bold text-slate-800">
                  Driver Records
                </div>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    Full name, verified +251 phone number, securely hashed
                    6-digit PIN, unique 6-digit Driver Code, car model, vehicle
                    plate number, and optional agent code
                  </li>
                  <li>
                    Routes and mid-route stop fares created, active and finished
                    trip records, live seat occupancy, wallet balance, and
                    withdrawal requests
                  </li>
                  <li>
                    App preferences &amp; diagnostics: payment view mode
                    (Basic/Advanced), voice, vibration, and next-stop alert
                    settings, language (EN/AM), theme, and device audio/TTS
                    readiness checks used to announce fares and next-stop alerts
                    aloud
                  </li>
                </ul>
              </section>

              <section className="space-y-3">
                <SectionHeading>
                  1.2 Legal Bases for Processing
                </SectionHeading>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Contract Performance:
                    </strong>{' '}
                    Required to register accounts, verify OTPs, connect
                    passengers to driver trips, settle AddisPay fares, and
                    credit driver wallets and TarifPay Coins.
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Legal Obligation:
                    </strong>{' '}
                    Mandated by applicable Ethiopian transport, financial
                    record-keeping, and consumer-protection statutes.
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Legitimate Interests:
                    </strong>{' '}
                    Protecting platform integrity through security audit logs,
                    rate-limiting, and verification of fare settlements.
                  </li>
                </ul>
              </section>

              <section className="space-y-3">
                <SectionHeading>1.3 Third-Party Disclosures</SectionHeading>
                <p>
                  TarifPay does not sell or distribute user data. Transmission
                  is limited to:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    AddisPay (In-App H5 Mini App &amp; Merchant Gateway
                    checkout, settlement callbacks, and merchant payouts)
                  </li>
                  <li>
                    GeezSMS (delivering 6-digit verification OTPs to +251 mobile
                    numbers)
                  </li>
                  <li>
                    Encrypted cloud database (TiDB Cloud over TLS) and hosting
                    providers under strict confidentiality and security controls
                  </li>
                  <li>
                    Law enforcement authorities or courts upon statutory warrant
                  </li>
                </ul>
              </section>

              <section className="space-y-3 pb-4">
                <SectionHeading>1.4 Data Retention</SectionHeading>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Profile Erasure:
                    </strong>{' '}
                    Personal profiles are deleted or anonymized within 30
                    business days of an account deletion request (drivers can
                    also delete their account directly in the TarifPay Driver
                    app).
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      Trip, Payment &amp; Audit Records:
                    </strong>{' '}
                    Fare transactions, withdrawal logs, and security audit logs
                    are retained securely for financial reconciliation, dispute
                    resolution, and abuse prevention, then anonymized.
                  </li>
                  <li>
                    <strong className="font-semibold text-slate-800">
                      OTP Verification Codes:
                    </strong>{' '}
                    One-time verification codes expire after 5 minutes and are
                    stored only as cryptographic hashes.
                  </li>
                </ul>
              </section>
            </>
          )}

        </div>
      </div>
    </div>
  );
}
