export type Lang = 'en' | 'am';
export type PortalTheme = 'light' | 'dark' | 'system';

// ---------------- Passenger & Mini App Types ----------------

export interface PassengerProfile {
  id: string;
  fullName: string;
  phone: string | null;
  coinsBalance: number;
  lifetimeCoins: number;
  totalTrips: number;
  totalSpent: number;
  avgCost?: number;
}

export interface MidRouteStop {
  id: string;
  name: string;
  fare: number;
  sortOrder: number;
}

export interface DriverLookupResponse {
  driver: {
    driverCode: string;
    fullName: string;
    carModel: string;
    plateNumber: string;
    paymentMode: 'BASIC' | 'ADVANCED';
    seatCount: number;
  };
  activeRoute: {
    id: string;
    fromName: string;
    toName: string;
    fare: number;
    stops: MidRouteStop[];
  } | null;
  activeTrip: {
    id: string;
    routeId: string | null;
    status: 'ACTIVE' | 'FINISHED';
    seatCount: number;
    seats: boolean[];
    totalPaid: number;
    ridersCount: number;
  } | null;
  commissionPercent?: number;
}

export interface TravelRecord {
  id: string;
  amount: number;
  seatNumber: number | null;
  coinsEarned: number;
  createdAt: string;
  driver: {
    fullName: string;
    driverCode: string;
    carModel: string;
    plateNumber: string;
  };
  route: {
    fromName: string;
    toName: string;
  } | null;
}

export interface PassengerMeResponse {
  passenger: PassengerProfile;
  travels: TravelRecord[];
}

export interface PreOrderResponse {
  mode: 'live' | 'sandbox_mock';
  orderId: string;
  merchOrderId: string;
  uuid: string;
  checkoutUrl: string | null;
  baseFare?: number;
  commissionAmount?: number;
  commissionPercent?: number;
  amount: number;
  seatNumber: number | null;
  seatNumbers?: number[];
  token?: string;
  passenger?: PassengerProfile;
  driver: {
    driverCode: string;
    fullName: string;
    carModel: string;
    plateNumber: string;
  };
}

export interface CampaignPrizeSummary {
  id?: string;
  participantType: 'PASSENGER' | 'DRIVER';
  prizeName: string;
  prizeDescription: string | null;
  prizeDetails: string | null;
  prizeStatus?: 'CONFIGURED' | 'ALLOCATED' | 'AWARDED' | 'FORFEITED';
  awardInfo?: string | null;
}

export type CampaignEntryStatus =
  | 'PENDING'
  | 'VALID'
  | 'INVALIDATED'
  | 'SELECTED'
  | 'WINNER_CONFIRMED'
  | 'NOT_SELECTED';

export type CampaignStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'CLOSED'
  | 'DRAW_COMPLETED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface PassengerCampaignSummary {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: CampaignStatus;
  startDate: string;
  endDate: string;
  durationDays: number;
  prize: {
    prizeName: string;
    prizeDescription: string | null;
    prizeDetails: string | null;
  } | null;
}

export interface PassengerCampaignEntry {
  publicEntryNumber: string;
  status: CampaignEntryStatus;
  seatNumber: number | null;
  seatSequence: number | null;
  seatsInPurchase: number;
  paymentReference: string | null;
  routeReference: string | null;
  vehicleReference: string | null;
  issuedAt: string;
  invalidationReason: string | null;
  invalidatedAt: string | null;
  campaign: {
    id: string;
    name: string;
    code: string;
    status: CampaignStatus;
    endDate: string;
  };
}

export interface PassengerEntriesResponse {
  activeCampaign: PassengerCampaignSummary | null;
  closedCampaign: PassengerCampaignSummary | null;
  totalValidEntries: number;
  pagination: {
    page: number;
    limit: number;
    totalCount: number;
    totalPages: number;
  };
  entries: PassengerCampaignEntry[];
}

export interface OrderVerificationResponse {
  merchOrderId: string;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
  amount: number;
  seatNumber: number | null;
  coinsEarned: number;
  campaignEntries?: Array<{
    publicEntryNumber: string;
    status: string;
    seatNumber: number | null;
  }>;
  paidAt: string | null;
  createdAt: string;
}

// ---------------- Admin Console Types ----------------

export type UserType = 'PASSENGER' | 'DRIVER' | 'STAFF';

export type StaffRole = 'SUPER_ADMIN' | 'CEO' | 'OPERATIONS' | 'FINANCE';

export type StaffPermission =
  | 'DASHBOARD_VIEW'
  | 'DRIVERS_VIEW'
  | 'DRIVERS_VERIFY'
  | 'PASSENGERS_VIEW'
  | 'CAMPAIGNS_VIEW'
  | 'CAMPAIGNS_PREPARE'
  | 'CAMPAIGNS_APPROVE'
  | 'CAMPAIGNS_DRAW'
  | 'CAMPAIGNS_REPORTS_VIEW'
  | 'TRANSACTIONS_VIEW'
  | 'FINANCIAL_SUMMARY_VIEW'
  | 'WITHDRAWALS_RECONCILE'
  | 'REFUNDS_REQUEST'
  | 'REFUNDS_APPROVE'
  | 'AUDIT_LOGS_VIEW'
  | 'STAFF_MANAGE'
  | 'SETTINGS_MANAGE'
  | 'FINANCIAL_SETTINGS_MANAGE';

export interface AdminUser {
  id?: string;
  userType?: UserType;
  fullName?: string;
  email?: string | null;
  phone?: string | null;
  profilePicture?: string | null;
  role: 'admin';
  adminRole?: StaffRole;
  staffRole?: StaffRole;
  permissions?: StaffPermission[];
  isActive?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  addispayMode?: string;
  nodeEnv?: string;
}

export interface AdminPassengerItem {
  id: string;
  fullName: string;
  phone: string | null;
  totalTrips: number;
  totalSpent: number;
  coinsBalance: number;
  lifetimeCoins?: number;
  createdAt: string;
  validEntries: number;
  invalidatedEntries: number;
  winnerEntries: number;
  totalEntries: number;
  paidOrdersCount: number;
  refundCount: number;
  lastRideAt: string | null;
}

export interface AdminPassengersSummary {
  totalPassengers: number;
  totalPaidTrips: number;
  totalSpent: number;
  totalValidEntries: number;
}

export interface AdminPassengerDetailResponse {
  passenger: AdminPassengerItem;
  recentEntries: Array<{
    id: string;
    publicEntryNumber: string;
    campaignId: string;
    campaignName: string;
    campaignCode: string;
    campaignStatus: string;
    status: CampaignEntryStatus;
    seatNumber: number | null;
    seatsInPurchase: number;
    paymentReference: string | null;
    routeReference: string | null;
    vehicleReference: string | null;
    issuedAt: string;
    invalidationReason: string | null;
    invalidatedAt: string | null;
  }>;
  recentOrders: Array<{
    id: string;
    merchOrderId: string;
    amount: number;
    refundedAmount: number;
    seatNumber: number | null;
    status: string;
    paidAt: string | null;
    createdAt: string;
    driverName: string;
    driverCode: string;
    plateNumber: string;
    carModel: string;
    routeName: string | null;
    entriesCount: number;
  }>;
  refundRequests: Array<{
    id: string;
    merchOrderId: string;
    grossAmount: number;
    status: string;
    reason: string;
    transferReference: string | null;
    createdAt: string;
  }>;
}

export interface SecurityChecklistResponse {
  readyCount: number;
  totalCount: number;
  checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    actorType: string;
    actorId: string | null;
    action: string;
    status: string;
    ip: string | null;
    details: string | null;
    createdAt: string;
  }>;
}

export interface AdminAuditLogItem {
  id: string;
  actorType: string;
  actorId: string | null;
  action: string;
  status: string;
  targetType?: string | null;
  targetId?: string | null;
  previousValues?: string | null;
  newValues?: string | null;
  ip: string | null;
  details: string | null;
  createdAt: string;
}

export interface AdminAuditLogsResponse {
  items: AdminAuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  latestDate: string | null;
  effectiveDate: string | null;
}

export interface HistoryChangeDiff {
  field: string;
  labelEn: string;
  labelAm: string;
  oldValue: string;
  newValue: string;
}

export interface ReadableHistoryItem {
  id: string;
  area:
    | 'STAFF'
    | 'MONEY_SETTINGS'
    | 'SYSTEM_SETTINGS'
    | 'DRIVERS'
    | 'ROUTES'
    | 'CAMPAIGNS'
    | 'REFUNDS_WITHDRAWALS';
  action: string;
  actorName: string;
  actorRole: string | null;
  targetId: string | null;
  targetName: string;
  summaryEn: string;
  summaryAm: string;
  changes: HistoryChangeDiff[];
  createdAt: string;
}

export interface StaffRoleHolderRecord {
  id: string;
  staffId: string | null;
  fullName: string;
  maskedPhone: string | null;
  role: StaffRole;
  roleLabelEn: string;
  roleLabelAm: string;
  startedAt: string | null;
  startedAtRecorded: boolean;
  endedAt: string | null;
  status: 'CURRENT' | 'FORMER' | 'DEACTIVATED';
  sourceNoteEn: string;
  sourceNoteAm: string;
}

export interface HistoryPersonOption {
  id: string;
  label: string;
}

export interface StaffHistoryResponse {
  roleHolders: StaffRoleHolderRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MoneyConfigPeriodRecord {
  id: string;
  commissionPercent: string;
  withdrawalsEnabled: boolean | null;
  minWithdrawalBirr: string;
  maxWithdrawalBirr: string;
  dailyWithdrawalLimitBirr: string;
  changedByName: string;
  reason: string | null;
  appliedFrom: string | null;
  appliedUntil: string | null;
  isCurrent: boolean;
}

export interface MoneySettingsHistoryResponse {
  periods: MoneyConfigPeriodRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface SystemSettingPeriodRecord {
  id: string;
  appName: string;
  supportEmail: string;
  defaultLanguage: string;
  maintenanceMode: boolean | null;
  requireMfaForStaff: boolean | null;
  minPasswordLength: string;
  maxFailedLoginAttempts: string;
  sessionTimeoutMinutes: string;
  changedByName: string;
  appliedFrom: string | null;
  appliedUntil: string | null;
  isCurrent: boolean;
}

export interface SystemSettingsHistoryResponse {
  periods: SystemSettingPeriodRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DriverLifecycleSummaryRecord {
  driverId: string;
  fullName: string;
  driverCode: string;
  maskedPhone: string;
  carModel: string;
  plateNumber: string;
  registeredAt: string;
  verifiedStatus: 'VERIFIED' | 'PENDING' | 'SUSPENDED';
  verifiedAt: string | null;
  verifiedByName: string;
  maskedPayoutAccount: string | null;
  payoutAccountType: string | null;
  payoutUpdatedAt: string | null;
}

export interface DriversHistoryResponse {
  lifecycle: DriverLifecycleSummaryRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface RouteFareSummaryRecord {
  routeId: string;
  driverId: string;
  driverName: string;
  driverCode: string;
  plateNumber: string;
  fromName: string;
  toName: string;
  currentFare: string;
  previousFare: string;
  isActive: boolean;
  createdAt: string;
  lastFareChangedAt: string | null;
}

export interface RoutesHistoryResponse {
  routes: RouteFareSummaryRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CampaignLifecycleSummaryRecord {
  campaignId: string;
  name: string;
  code: string;
  status: string;
  createdByName: string;
  createdAt: string;
  approvedByName: string;
  approvedAt: string | null;
  approvalReference: string | null;
  frozenCount: number;
  drawnCount: number;
  verifiedWinnersCount: number;
  awardedWinnersCount: number;
}

export interface CampaignsHistoryResponse {
  campaigns: CampaignLifecycleSummaryRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface WithdrawalSummaryRecord {
  transactionId: string;
  driverId: string;
  driverName: string;
  driverCode: string;
  maskedPhone: string;
  amount: string;
  status: string;
  maskedPayoutAccount: string | null;
  failureReason: string | null;
  requestedAt: string;
  updatedAt: string;
}

export interface WithdrawalsHistoryResponse {
  withdrawals: WithdrawalSummaryRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface RefundSummaryRecord {
  refundId: string;
  merchOrderId: string;
  driverName: string;
  driverCode: string;
  maskedDriverPhone: string;
  passengerName: string | null;
  maskedPassengerPhone: string | null;
  grossAmount: string;
  status: string;
  reason: string;
  requestedByName: string;
  reviewedByName: string;
  completedByName: string;
  transferReference: string | null;
  requestedAt: string;
  reviewedAt: string | null;
  completedAt: string | null;
}

export interface RefundsHistoryResponse {
  refunds: RefundSummaryRecord[];
  items: ReadableHistoryItem[];
  people: HistoryPersonOption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DriverSummary {
  id: string;
  driverCode: string;
  fullName: string;
  phone: string;
  carModel: string;
  seatCount?: number;
  plateNumber: string;
  agentCode: string | null;
  isVerified: boolean;
  isSuspended?: boolean;
  suspendedReason?: string | null;
  suspendedAt?: string | null;
  paymentMode: 'BASIC' | 'ADVANCED';
  offlinePayments: boolean;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  nextStopEnabled: boolean;
  theme: 'SYSTEM' | 'LIGHT' | 'DARK';
  language: 'EN' | 'AM';
  balance: number;
  totalIncome: number;
  totalPassengers: number;
  totalTrips: number;
  activeRouteId: string | null;
  payoutAccountType?: string | null;
  payoutAccountNumber?: string | null;
  payoutAccountName?: string | null;
  payoutUpdatedAt?: string | null;
  createdAt: string;
  counts?: {
    routes: number;
    trips: number;
    transactions: number;
  };
}

export interface AdminRouteItem {
  id: string;
  fromName: string;
  toName: string;
  fare: number;
  stops: MidRouteStop[];
  createdAt: string;
  isActive?: boolean;
  driver?: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    plateNumber: string;
  };
}

export interface AdminTripItem {
  id: string;
  routeId: string | null;
  status: 'ACTIVE' | 'FINISHED';
  seatCount: number;
  seats: boolean[];
  totalPaid: number;
  ridersCount: number;
  startedAt: string;
  finishedAt: string | null;
  driver?: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    carModel: string;
    plateNumber: string;
  };
  route?: {
    id: string;
    fromName: string;
    toName: string;
    fare: number;
  } | null;
}

export interface AdminTransactionItem {
  id: string;
  tripId: string | null;
  type: 'FARE' | 'WITHDRAWAL' | 'REFUND';
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  amount: number;
  grossAmount?: number;
  commissionAmount?: number;
  addispayShareAmount?: number;
  tarifpayShareAmount?: number;
  commissionPercentApplied?: number;
  addispaySharePercentApplied?: number;
  tarifpaySharePercentApplied?: number;
  seatNumber: number | null;
  reference: string | null;
  idempotencyKey?: string | null;
  balanceRestoredAt?: string | null;
  failureReason?: string | null;
  processedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  driver?: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    plateNumber: string;
  };
}

export type RefundRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export interface AdminRefundRequestItem {
  id: string;
  merchOrderId: string;
  paymentOrderId: string;
  transactionId: string | null;
  driverId: string;
  passengerId: string | null;
  seatNumbers: number[];
  grossAmount: number;
  driverNetReversal: number;
  commissionReversal: number;
  addispayShareReversal: number;
  tarifpayShareReversal: number;
  driverBalanceShortfall: number;
  reason: string;
  status: RefundRequestStatus;
  requestedById: string;
  reviewedById: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  transferReference: string | null;
  completedById: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  driver: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    plateNumber: string;
    balance?: number;
  } | null;
  passenger: {
    id: string;
    fullName: string;
    phone: string | null;
  } | null;
  requestedBy: {
    id: string;
    fullName: string;
    role: StaffRole;
  } | null;
  reviewedBy: {
    id: string;
    fullName: string;
    role: StaffRole;
  } | null;
  completedBy: {
    id: string;
    fullName: string;
    role: StaffRole;
  } | null;
}

export interface TransactionCommissionSummary {
  commissionConfigured: boolean;
  grossTotal: number;
  driverNetTotal: number;
  commissionTotal: number;
  addispayShareTotal: number;
  tarifpayShareTotal: number;
}

export interface CommissionConfig {
  id: string | null;
  isConfigured: boolean;
  commissionPercent: number;
  addispaySharePercent: number;
  tarifpaySharePercent: number;
  withdrawalsEnabled: boolean;
  minWithdrawalBirr: number;
  maxWithdrawalBirr: number;
  dailyWithdrawalLimitBirr: number;
  roundingPolicy: string;
  updatedAt: string | null;
  updatedBy: {
    id: string;
    fullName: string;
    phone: string;
  } | null;
}

export interface CommissionHistoryItem {
  id: string;
  actorId: string | null;
  status: string;
  details: string | null;
  createdAt: string;
}

export interface OverviewResponse {
  stats: {
    totalDrivers: number;
    verifiedDrivers: number;
    pendingDrivers?: number;
    suspendedDrivers?: number;
    activeTrips: number;
    totalTrips: number;
    totalRoutes: number;
    totalPassengers?: number;
    totalTransactions: number;
    pendingWithdrawals?: number;
    pendingRefundRequests?: number;
    pendingCampaignApprovals?: number;
    activeBannersCount?: number;
    activeStaffCount?: number;
    auditEvents24h?: number;
    auditFailures24h?: number;
    grossVolume?: number;
    driverNetVolume?: number;
    totalCommission?: number;
    addispayShareTotal?: number;
    tarifpayShareTotal?: number;
    commissionConfigured?: boolean;
    totalWithdrawn?: number;
    pendingWithdrawalAmount?: number;
    totalDriverBalances?: number;
  };
  reports?: {
    fleet: {
      totalDrivers: number;
      verifiedDrivers: number;
      pendingDrivers: number;
      suspendedDrivers: number;
      activeTrips: number;
      totalTrips: number;
      totalRoutes: number;
      totalPassengers: number;
      pendingVerificationQueue?: Array<{
        id: string;
        fullName: string;
        driverCode: string;
        carModel: string;
        plateNumber: string;
        createdAt: string;
      }>;
    };
    finance?: {
      commissionConfigured: boolean;
      commissionPercent: number;
      withdrawalsEnabled: boolean;
      minWithdrawalBirr: number;
      maxWithdrawalBirr: number;
      dailyWithdrawalLimitBirr: number;
      pendingWithdrawalItems: Array<{
        id: string;
        amount: number;
        status: string;
        driverName: string;
        driverCode: string;
        plateNumber: string;
        createdAt: string;
      }>;
    };
    campaigns: {
      activeCount: number;
      draftCount: number;
      pendingApprovalCount: number;
      closedCount: number;
      totalValidEntries: number;
      activeBannersCount?: number;
      items: Array<{
        id: string;
        name: string;
        code: string;
        status: string;
        startDate: string;
        endDate: string;
        entriesCount: number;
        passengerPrize: string | null;
        driverPrize: string | null;
      }>;
    };
    refunds: {
      pendingCount: number;
      approvedCount: number;
      completedCount: number;
      recentItems: Array<{
        id: string;
        merchOrderId: string;
        grossAmount: number;
        driverNetReversal?: number;
        commissionReversal?: number;
        driverBalanceShortfall?: number;
        reason: string;
        status: RefundRequestStatus;
        requestedById: string;
        requestedByName: string;
        driverName: string;
        driverCode: string;
        createdAt: string;
      }>;
    };
    governance?: {
      activeStaffCount: number;
      totalStaffCount: number;
      auditEvents24h?: number;
      auditFailures24h?: number;
      staffByRole?: Array<{
        role: StaffRole;
        count: number;
      }>;
      recentAuditLogs: Array<{
        id: string;
        actorType: string;
        actorId: string | null;
        action: string;
        status: string;
        details: string | null;
        createdAt: string;
      }>;
    };
    system?: {
      maintenanceMode: boolean;
      requireMfaForStaff: boolean;
      addispayMode: string;
      addispayConfigured: boolean;
      smsConfigured: boolean;
      dbHealthy: boolean;
      failedWebhooksLast24h: number;
    };
  };
  dailyRevenue: Array<{
    date: string;
    amount: number;
    count: number;
  }>;
  recentTransactions: AdminTransactionItem[];
}

export interface DriversSummaryStats {
  totalDrivers: number;
  verifiedDrivers: number;
  activeToday: number;
  monthlyEarnings: number;
}

export type DriverPerformanceRange = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface DriverTrendPoint {
  key: string;
  label: string;
  trips: number;
  income: number;
}

export interface DriverTopRouteItem {
  routeId: string | null;
  label: string;
  tripsCount: number;
  income: number;
  sharePercent: number;
}

export interface DriverDetailResponse {
  range: DriverPerformanceRange;
  windowStart: string;
  windowEnd: string;
  driver: DriverSummary;
  periodSummary: {
    totalTrips: number;
    totalPassengers: number;
    totalIncome: number;
    routesCovered: number;
  };
  trendSeries: DriverTrendPoint[];
  topRoutes: DriverTopRouteItem[];
  routes: AdminRouteItem[];
  trips: AdminTripItem[];
  transactions: AdminTransactionItem[];
}

// ---------------- Campaign & Lottery Admin Types ----------------

export interface AdminCampaignRule {
  id: string;
  participantType: 'PASSENGER' | 'DRIVER';
  requireVerifiedDriver: boolean;
  requireRegisteredVehicle: boolean;
  requireAssignedRoute: boolean;
  requireDistinctRouteEndpoints: boolean;
  minTripDurationSeconds: number;
  minTripRiders: number;
  minTripTotalPaid: number;
  requireLocationCheckpoint: boolean;
  minAgeNote: string | null;
  maxEntriesPerParticipant: number | null;
  notes: string | null;
}

export interface AdminCampaignWinner {
  id: string;
  campaignId: string;
  drawId: string;
  entryId: string;
  participantType: 'PASSENGER' | 'DRIVER';
  rank: number;
  isReserve: boolean;
  verificationStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'DISQUALIFIED';
  awardStatus: 'PENDING' | 'SCHEDULED' | 'HANDED_OVER' | 'CANCELLED';
  verificationNotes: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  handoverDate: string | null;
  handoverNotes: string | null;
  entry: { publicEntryNumber: string; status: CampaignEntryStatus };
  passenger: { id: string; fullName: string; phone: string | null } | null;
  driver: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    plateNumber: string;
    carModel: string;
  } | null;
}

export interface AdminCampaignDraw {
  id: string;
  campaignId: string;
  participantType: 'PASSENGER' | 'DRIVER';
  drawStatus: 'FROZEN' | 'COMPLETED' | 'SUPERSEDED';
  eligibleEntryCount: number;
  frozenListHash: string;
  reserveCount: number;
  drawMethod: string;
  drawVersion: string;
  frozenAt: string;
  drawnAt: string | null;
  operatorEmail: string;
  evidenceReference: string | null;
  repeatReason: string | null;
  repeatAuthRef: string | null;
  previousDrawId: string | null;
  isActiveResult: boolean;
  winners: AdminCampaignWinner[];
}

export interface AdminCampaignItem {
  id: string;
  name: string;
  code: string;
  description: string | null;
  startDate: string;
  endDate: string;
  durationDays: number;
  status: CampaignStatus;
  termsAndConditions: string | null;
  passengerEntryLimit: number | null;
  driverEntryLimit: number | null;
  passengerSeq: number;
  driverSeq: number;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  approvalReference: string | null;
  approvingAuthority: string | null;
  approvalNotes: string | null;
  legalAuthorizationConfirmed: boolean;
  closedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  prizes: CampaignPrizeSummary[];
  eligibilityRules: AdminCampaignRule[];
  counts: {
    passengerValid: number;
    passengerInvalid: number;
    driverValid: number;
    driverInvalid: number;
  };
  draws: AdminCampaignDraw[];
}

export interface AdminCampaignOverview {
  stats: {
    activeCampaigns: number;
    scheduledCampaigns: number;
    totalCampaigns: number;
    passengerValidEntries: number;
    driverValidEntries: number;
    invalidatedEntries: number;
    eligiblePassengers: number;
    eligibleDrivers: number;
    duplicatePreventedCount: number;
    refundInvalidationCount: number;
    driverVerificationFailures: number;
  };
  recentAuditLogs: Array<{
    id: string;
    campaignId: string | null;
    adminEmail: string;
    action: string;
    entityType: string;
    entityId: string | null;
    reason: string | null;
    createdAt: string;
  }>;
}

export interface AdminCampaignEntryItem {
  id: string;
  campaignId: string;
  publicEntryNumber: string;
  sequenceNumber: number;
  participantType: 'PASSENGER' | 'DRIVER';
  paymentReference: string | null;
  tripReference: string | null;
  routeReference: string | null;
  vehicleReference: string | null;
  seatNumber: number | null;
  seatSequence: number | null;
  seatsInPurchase: number;
  status: CampaignEntryStatus;
  issuedAt: string;
  invalidationReason: string | null;
  invalidatedAt: string | null;
  passenger: { id: string; fullName: string; phone: string | null } | null;
  driver: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    plateNumber: string;
    carModel: string;
  } | null;
}

export type BannerDisplayMode = 'ALWAYS' | 'SCHEDULED';
export type BannerButtonAction = 'NONE' | 'SCROLL_REWARDS' | 'JOIN_RIDE' | 'SCROLL_DRIVERS';

export interface PublicBannerItem {
  id: string;
  titleEn: string;
  titleAm: string;
  buttonLabelEn: string | null;
  buttonLabelAm: string | null;
  buttonAction: BannerButtonAction;
  imageDataUrl: string;
  displayMode: BannerDisplayMode;
  durationSeconds: number;
  sortOrder: number;
}

export interface AdminCampaignBannerItem extends PublicBannerItem {
  startAt: string | null;
  endAt: string | null;
  isActive: boolean;
  runtimeStatus: 'LIVE' | 'SCHEDULED' | 'EXPIRED' | 'PAUSED';
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SystemSettingsConfig {
  appName: string;
  supportEmail: string;
  defaultLanguage: 'EN' | 'AM';
  maintenanceMode: boolean;
  requireMfaForStaff: boolean;
  minPasswordLength: number;
  maxFailedLoginAttempts: number;
  sessionTimeoutMinutes: number;
  updatedAt: string | null;
}

export interface SystemSettingsStatus {
  integrations: {
    addispayMode: string;
    addispayConfigured: boolean;
    addispayBaseUrl: string;
    addispayNotifyUrl: string;
    webhookSecretConfigured: boolean;
  };
  notifications: {
    smsConfigured: boolean;
    smsProvider: string;
    smsSenderId: string | null;
    pushConfigured: boolean;
    realtimeDriverEvents: string;
  };
  health: {
    apiHealthy: boolean;
    dbHealthy: boolean;
    failedWebhooksLast24h: number;
    nodeEnv: string;
  };
  backups: {
    provider: string;
    scheduleNote: string;
    lastRestoreVerified: string;
  };
}
