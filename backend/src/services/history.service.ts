import { AdminRole, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { maskAccountNumber, maskPhone } from './auditLog.service';

export interface HistoryChangeDiff {
  field: string;
  labelEn: string;
  labelAm: string;
  oldValue: string;
  newValue: string;
}

export interface ReadableHistoryItem {
  id: string;
  area: 'STAFF' | 'MONEY_SETTINGS' | 'SYSTEM_SETTINGS' | 'DRIVERS' | 'ROUTES' | 'CAMPAIGNS' | 'REFUNDS_WITHDRAWALS';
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
  role: AdminRole;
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

export interface StaffHistoryQuery {
  role?: string;
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

export interface MoneySettingsHistoryQuery {
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

export type SystemSettingCategoryFilter = 'ALL' | 'MAINTENANCE' | 'SECURITY' | 'GENERAL';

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

export interface SystemSettingsHistoryQuery {
  category?: string;
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

export type DriverHistoryEventFilter =
  | 'ALL'
  | 'REGISTRATION'
  | 'VERIFICATION'
  | 'SUSPENSION'
  | 'PAYOUT'
  | 'PROFILE';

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

export interface DriversHistoryQuery {
  driverId?: string;
  eventType?: string;
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

export type RouteHistoryEventFilter =
  | 'ALL'
  | 'FARE'
  | 'CREATED'
  | 'SWAPPED'
  | 'ACTIVATED'
  | 'DELETED';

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

export interface RoutesHistoryQuery {
  driverId?: string;
  routeId?: string;
  eventType?: string;
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

export type CampaignHistoryEventFilter =
  | 'ALL'
  | 'CREATION'
  | 'APPROVAL'
  | 'DRAW'
  | 'WINNER'
  | 'LIFECYCLE';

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

export interface CampaignsHistoryQuery {
  campaignId?: string;
  eventType?: string;
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

export interface WithdrawalsHistoryQuery {
  driverId?: string;
  status?: string;
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

export interface RefundsHistoryQuery {
  requestedById?: string;
  passengerId?: string;
  refundId?: string;
  status?: string;
  search?: string;
  person?: string;
  from?: string;
  to?: string;
  date?: string;
  page?: number;
  pageSize?: number;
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

const NOT_RECORDED_EN = 'Not recorded';
const NOT_RECORDED_AM = 'አልተመዘገበም';

const ROLE_LABELS: Record<AdminRole, { en: string; am: string }> = {
  SUPER_ADMIN: { en: 'System Admin', am: 'የስርዓት አስተዳዳሪ' },
  CEO: { en: 'CEO', am: 'ዋና ሥራ አስፈጻሚ' },
  OPERATIONS: { en: 'Operational Officer', am: 'የኦፕሬሽን ባለሙያ' },
  FINANCE: { en: 'Finance Officer', am: 'የፋይናንስ ባለሙያ' },
};

const FIELD_LABELS: Record<string, { en: string; am: string }> = {
  fullName: { en: 'Full name', am: 'ሙሉ ስም' },
  phone: { en: 'Phone', am: 'ስልክ' },
  email: { en: 'Email', am: 'ኢሜይል' },
  role: { en: 'Role', am: 'ሚና' },
  permissions: { en: 'Permissions', am: 'ፈቃዶች' },
  isActive: { en: 'Account status', am: 'የመለያ ሁኔታ' },
  passwordChanged: { en: 'Password', am: 'የይለፍ ቃል' },
  hasProfilePicture: { en: 'Profile photo', am: 'የመገለጫ ፎቶ' },
};

const STAFF_ACTIONS = [
  'STAFF_ACCOUNT_CREATED',
  'STAFF_ACCOUNT_UPDATED',
  'SUPER_ADMIN_CREATED_BY_SCRIPT',
  'SUPER_ADMIN_PROFILE_UPDATED',
  'SUPER_ADMIN_PASSWORD_UPDATED',
];

function parseJsonRecord(raw?: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function isAdminRole(val: unknown): val is AdminRole {
  return (
    val === 'SUPER_ADMIN' ||
    val === 'CEO' ||
    val === 'OPERATIONS' ||
    val === 'FINANCE'
  );
}

function formatRole(role: unknown, lang: 'en' | 'am'): string {
  if (isAdminRole(role)) {
    return ROLE_LABELS[role][lang];
  }
  return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
}

function formatFieldValue(
  field: string,
  val: unknown,
  lang: 'en' | 'am',
): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  if (field === 'role') {
    return formatRole(val, lang);
  }
  if (field === 'isActive') {
    if (val === true) return lang === 'am' ? 'ንቁ' : 'Active';
    if (val === false) return lang === 'am' ? 'የታገደ' : 'Deactivated';
  }
  if (field === 'passwordChanged') {
    return val === true
      ? lang === 'am'
        ? 'ተቀይሯል'
        : 'Updated'
      : lang === 'am'
        ? 'አልተቀየረም'
        : 'Unchanged';
  }
  if (field === 'hasProfilePicture') {
    return val === true
      ? lang === 'am'
        ? 'ተቀምጧል'
        : 'Set'
      : lang === 'am'
        ? 'ተነስቷል'
        : 'Removed';
  }
  if (field === 'permissions' && Array.isArray(val)) {
    return lang === 'am'
      ? `${val.length} ፈቃዶች (${val.join(', ')})`
      : `${val.length} permission(s): ${val.join(', ')}`;
  }
  if (field === 'phone') {
    return maskPhone(String(val));
  }
  if (Array.isArray(val)) {
    return val.map(String).join(', ');
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val);
}

function buildChangesArray(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): HistoryChangeDiff[] {
  const keys = Array.from(
    new Set([...Object.keys(prev ?? {}), ...Object.keys(next ?? {})]),
  );
  const out: HistoryChangeDiff[] = [];

  for (const field of keys) {
    const label = FIELD_LABELS[field] ?? { en: field, am: field };
    const hasPrev = Boolean(prev && field in prev);
    const hasNext = Boolean(next && field in next);
    const oldValue = hasPrev
      ? formatFieldValue(field, prev![field], 'en')
      : NOT_RECORDED_EN;
    const newValue = hasNext
      ? formatFieldValue(field, next![field], 'en')
      : NOT_RECORDED_EN;

    out.push({
      field,
      labelEn: label.en,
      labelAm: label.am,
      oldValue,
      newValue,
    });
  }

  return out;
}

function extractNameFromDetails(
  action: string,
  details?: string | null,
): string | null {
  if (!details) return null;
  if (action === 'STAFF_ACCOUNT_CREATED') {
    const m = details.match(/account for (.+?) \(/);
    if (m?.[1]) return m[1].trim();
  }
  if (action === 'STAFF_ACCOUNT_UPDATED') {
    const m = details.match(/Updated staff (.+?) \(/);
    if (m?.[1]) return m[1].trim();
  }
  if (action === 'SUPER_ADMIN_CREATED_BY_SCRIPT') {
    const m = details.match(/Created SUPER_ADMIN \((.+?)\)/);
    if (m?.[1]) return m[1].trim();
  }
  if (action === 'SUPER_ADMIN_PROFILE_UPDATED') {
    const m = details.match(/Updated profile for (.+?)(?: \(|$)/);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function buildStaffLookupMaps(
  staffRows: Array<{
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
    role: AdminRole;
    isActive: boolean;
    createdAt: Date;
  }>,
) {
  const byId = new Map<string, (typeof staffRows)[number]>();
  const byKey = new Map<string, (typeof staffRows)[number]>();

  for (const s of staffRows) {
    byId.set(s.id, s);
    byKey.set(s.id, s);
    byKey.set(s.phone, s);
    byKey.set(maskPhone(s.phone), s);
    if (s.email) {
      byKey.set(s.email.toLowerCase(), s);
    }
  }

  return { byId, byKey };
}

function buildDateWhere(query: StaffHistoryQuery): Prisma.DateTimeFilter | undefined {
  const isIsoDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));

  if (isIsoDate(query.date)) {
    return {
      gte: new Date(`${query.date}T00:00:00+03:00`),
      lte: new Date(`${query.date}T23:59:59.999+03:00`),
    };
  }

  if (isIsoDate(query.from) || isIsoDate(query.to)) {
    const filter: Prisma.DateTimeFilter = {};
    if (isIsoDate(query.from)) {
      filter.gte = new Date(`${query.from}T00:00:00+03:00`);
    }
    if (isIsoDate(query.to)) {
      filter.lte = new Date(`${query.to}T23:59:59.999+03:00`);
    }
    return filter;
  }

  return undefined;
}

export async function getStaffHistory(
  query: StaffHistoryQuery,
): Promise<StaffHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  const { byId, byKey } = buildStaffLookupMaps(staffRows);

  // Load chronological staff logs to reconstruct accurate role-holder intervals
  const allStaffLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { targetType: 'STAFF' },
        { action: { in: STAFF_ACTIONS } },
      ],
      status: 'SUCCESS',
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  const roleHolders: StaffRoleHolderRecord[] = [];
  const logsByStaffId = new Map<string, typeof allStaffLogs>();
  const scriptLogs: typeof allStaffLogs = [];

  for (const log of allStaffLogs) {
    if (log.action === 'SUPER_ADMIN_CREATED_BY_SCRIPT') {
      scriptLogs.push(log);
    }
    let resolvedId: string | null = log.targetId ?? null;
    if (!resolvedId && log.actorId) {
      resolvedId = byKey.get(log.actorId.toLowerCase())?.id ?? byKey.get(log.actorId)?.id ?? null;
    }
    if (resolvedId) {
      const list = logsByStaffId.get(resolvedId) ?? [];
      list.push(log);
      logsByStaffId.set(resolvedId, list);
    }
  }

  // Reconstruct role-holder periods for each current AdminAccount without ever guessing past gaps
  for (const staff of staffRows) {
    const staffLogs = logsByStaffId.get(staff.id) ?? [];
    const createdLog = staffLogs.find(
      (l) =>
        l.action === 'STAFF_ACCOUNT_CREATED' ||
        l.action === 'SUPER_ADMIN_CREATED_BY_SCRIPT',
    );
    const createdNew = parseJsonRecord(createdLog?.newValues);

    let initialRole: AdminRole = staff.role;
    if (createdNew && isAdminRole(createdNew.role)) {
      initialRole = createdNew.role;
    } else {
      const firstRoleChange = staffLogs.find((l) => {
        const prev = parseJsonRecord(l.previousValues);
        return prev && isAdminRole(prev.role);
      });
      if (firstRoleChange) {
        const prev = parseJsonRecord(firstRoleChange.previousValues);
        if (prev && isAdminRole(prev.role)) {
          initialRole = prev.role;
        }
      }
    }

    let currentRole: AdminRole = initialRole;
    let currentStart: Date = createdLog?.createdAt ?? staff.createdAt;
    let currentActive = true;
    let periodSeq = 0;

    for (const log of staffLogs) {
      if (log.action !== 'STAFF_ACCOUNT_UPDATED') continue;
      const prev = parseJsonRecord(log.previousValues);
      const next = parseJsonRecord(log.newValues);
      const roleChanged = Boolean(next && isAdminRole(next.role) && next.role !== currentRole);
      const activeChanged = Boolean(next && typeof next.isActive === 'boolean' && next.isActive !== currentActive);

      if (roleChanged) {
        const oldRoleLabel = ROLE_LABELS[currentRole];
        roleHolders.push({
          id: `${staff.id}-period-${periodSeq++}`,
          staffId: staff.id,
          fullName: staff.fullName,
          maskedPhone: maskPhone(staff.phone),
          role: currentRole,
          roleLabelEn: oldRoleLabel.en,
          roleLabelAm: oldRoleLabel.am,
          startedAt: currentStart.toISOString(),
          startedAtRecorded: true,
          endedAt: log.createdAt.toISOString(),
          status: 'FORMER',
          sourceNoteEn: `Changed role to ${ROLE_LABELS[next!.role as AdminRole].en}`,
          sourceNoteAm: `ሚና ወደ ${ROLE_LABELS[next!.role as AdminRole].am} ተቀይሯል`,
        });
        currentRole = next!.role as AdminRole;
        currentStart = log.createdAt;
        if (typeof next!.isActive === 'boolean') {
          currentActive = next!.isActive;
        }
      } else if (activeChanged) {
        if (next!.isActive === false) {
          const rLabel = ROLE_LABELS[currentRole];
          roleHolders.push({
            id: `${staff.id}-period-${periodSeq++}`,
            staffId: staff.id,
            fullName: staff.fullName,
            maskedPhone: maskPhone(staff.phone),
            role: currentRole,
            roleLabelEn: rLabel.en,
            roleLabelAm: rLabel.am,
            startedAt: currentStart.toISOString(),
            startedAtRecorded: true,
            endedAt: log.createdAt.toISOString(),
            status: 'DEACTIVATED',
            sourceNoteEn: 'Account deactivated',
            sourceNoteAm: 'መለያው ታግዷል',
          });
          currentActive = false;
        } else {
          currentStart = log.createdAt;
          currentActive = true;
        }
      } else if (prev && next && isAdminRole(prev.role) && isAdminRole(next.role)) {
        currentRole = next.role;
      }
    }

    if (currentActive && staff.isActive) {
      const rLabel = ROLE_LABELS[staff.role];
      roleHolders.push({
        id: `${staff.id}-current`,
        staffId: staff.id,
        fullName: staff.fullName,
        maskedPhone: maskPhone(staff.phone),
        role: staff.role,
        roleLabelEn: rLabel.en,
        roleLabelAm: rLabel.am,
        startedAt: currentStart.toISOString(),
        startedAtRecorded: true,
        endedAt: null,
        status: 'CURRENT',
        sourceNoteEn: createdLog
          ? 'Active role holder'
          : 'Active holder (start date from account creation)',
        sourceNoteAm: createdLog
          ? 'በአሁኑ ጊዜ በኃላፊነት ላይ'
          : 'በአሁኑ ጊዜ በኃላፊነት ላይ (መለያ ከተፈጠረበት ቀን ጀምሮ)',
      });
    } else if (currentActive && !staff.isActive) {
      // Account is currently deactivated, and no deactivated audit row existed (legacy case)
      const rLabel = ROLE_LABELS[staff.role];
      roleHolders.push({
        id: `${staff.id}-deactivated`,
        staffId: staff.id,
        fullName: staff.fullName,
        maskedPhone: maskPhone(staff.phone),
        role: staff.role,
        roleLabelEn: rLabel.en,
        roleLabelAm: rLabel.am,
        startedAt: currentStart.toISOString(),
        startedAtRecorded: true,
        endedAt: null,
        status: 'DEACTIVATED',
        sourceNoteEn: `Deactivated (end date: ${NOT_RECORDED_EN})`,
        sourceNoteAm: `የታገደ (ያበቃበት ቀን: ${NOT_RECORDED_AM})`,
      });
    }
  }

  // Include replaced historical System Admins recorded by createSuperAdmin.ts
  for (const log of scriptLogs) {
    const prev = parseJsonRecord(log.previousValues);
    const replaced = Array.isArray(prev?.replacedAccounts)
      ? (prev!.replacedAccounts as Array<Record<string, unknown>>)
      : null;

    if (replaced && replaced.length > 0) {
      for (let i = 0; i < replaced.length; i++) {
        const entry = replaced[i];
        const roleVal = isAdminRole(entry.role) ? entry.role : AdminRole.SUPER_ADMIN;
        roleHolders.push({
          id: `${log.id}-replaced-${i}`,
          staffId: typeof entry.id === 'string' ? entry.id : null,
          fullName:
            typeof entry.fullName === 'string' && entry.fullName.trim()
              ? entry.fullName
              : NOT_RECORDED_EN,
          maskedPhone:
            typeof entry.phone === 'string' ? maskPhone(entry.phone) : null,
          role: roleVal,
          roleLabelEn: ROLE_LABELS[roleVal].en,
          roleLabelAm: ROLE_LABELS[roleVal].am,
          startedAt: typeof entry.startedAt === 'string' ? entry.startedAt : null,
          startedAtRecorded: typeof entry.startedAt === 'string',
          endedAt: log.createdAt.toISOString(),
          status: 'FORMER',
          sourceNoteEn: 'Replaced by System Admin bootstrap script',
          sourceNoteAm: 'በሲስተም ስክሪፕት ተተክቷል',
        });
      }
    } else if (log.details && /removed (\d+) previous/i.test(log.details)) {
      const m = log.details.match(/removed (\d+) previous/i);
      const count = Number(m?.[1] ?? 0);
      if (count > 0) {
        roleHolders.push({
          id: `${log.id}-legacy-replaced`,
          staffId: null,
          fullName: NOT_RECORDED_EN,
          maskedPhone: null,
          role: AdminRole.SUPER_ADMIN,
          roleLabelEn: ROLE_LABELS.SUPER_ADMIN.en,
          roleLabelAm: ROLE_LABELS.SUPER_ADMIN.am,
          startedAt: null,
          startedAtRecorded: false,
          endedAt: log.createdAt.toISOString(),
          status: 'FORMER',
          sourceNoteEn: `${count} previous account(s) replaced (identity & start date ${NOT_RECORDED_EN})`,
          sourceNoteAm: `${count} ቀዳሚ መለያ(ዎች) ተተክተዋል (ስም እና መጀመሪያ ቀን ${NOT_RECORDED_AM})`,
        });
      }
    }
  }

  // Sort role holders newest first (Current holders first by startedAt desc, then former)
  roleHolders.sort((a, b) => {
    const aTime = new Date(a.endedAt ?? a.startedAt ?? 0).getTime();
    const bTime = new Date(b.endedAt ?? b.startedAt ?? 0).getTime();
    return bTime - aTime;
  });

  // Format readable activity feed items newest-first
  const dateWhere = buildDateWhere(query);
  const rawLogs = await prisma.auditLog.findMany({
    where: {
      OR: [{ targetType: 'STAFF' }, { action: { in: STAFF_ACTIONS } }],
      ...(dateWhere ? { createdAt: dateWhere } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const allItems: ReadableHistoryItem[] = rawLogs.map((log) => {
    const prev = parseJsonRecord(log.previousValues);
    const next = parseJsonRecord(log.newValues);
    const actorAccount = log.actorId
      ? byKey.get(log.actorId) ?? byKey.get(log.actorId.toLowerCase())
      : undefined;
    const targetAccount = log.targetId ? byId.get(log.targetId) : undefined;

    const actorName =
      log.actorType === 'SYSTEM'
        ? 'System'
        : actorAccount?.fullName ??
          (log.actorId ? maskPhone(log.actorId) : NOT_RECORDED_EN);
    const actorNameAm =
      log.actorType === 'SYSTEM'
        ? 'ሲስተም'
        : actorAccount?.fullName ??
          (log.actorId ? maskPhone(log.actorId) : NOT_RECORDED_AM);
    const actorRole = actorAccount ? ROLE_LABELS[actorAccount.role].en : null;

    const targetName =
      targetAccount?.fullName ??
      (typeof next?.fullName === 'string' && next.fullName.trim()
        ? next.fullName
        : null) ??
      extractNameFromDetails(log.action, log.details) ??
      NOT_RECORDED_EN;
    const targetNameAm =
      targetName === NOT_RECORDED_EN ? NOT_RECORDED_AM : targetName;

    let summaryEn = '';
    let summaryAm = '';

    if (log.action === 'STAFF_ACCOUNT_CREATED') {
      const roleEn = formatRole(next?.role ?? targetAccount?.role, 'en');
      const roleAm = formatRole(next?.role ?? targetAccount?.role, 'am');
      const phonePart =
        typeof next?.phone === 'string' ? ` (${maskPhone(next.phone)})` : '';
      summaryEn = `${actorName} created ${roleEn} account for ${targetName}${phonePart}.`;
      summaryAm = `${actorNameAm} ለ${targetNameAm}${phonePart} የ${roleAm} መለያ ፈጠረ።`;
    } else if (log.action === 'STAFF_ACCOUNT_UPDATED') {
      const partsEn: string[] = [];
      const partsAm: string[] = [];

      if (next && 'role' in next) {
        const oldR = prev && 'role' in prev ? formatRole(prev.role, 'en') : NOT_RECORDED_EN;
        const newR = formatRole(next.role, 'en');
        const oldRAm = prev && 'role' in prev ? formatRole(prev.role, 'am') : NOT_RECORDED_AM;
        const newRAm = formatRole(next.role, 'am');
        partsEn.push(`role changed from ${oldR} to ${newR} (permissions updated)`);
        partsAm.push(`ሚና ከ${oldRAm} ወደ ${newRAm} ተቀይሯል (ፈቃዶችም ተዘምነዋል)`);
      }
      if (next && 'isActive' in next) {
        if (next.isActive === false) {
          partsEn.push('account deactivated');
          partsAm.push('መለያ ታግዷል');
        } else {
          partsEn.push('account reactivated');
          partsAm.push('መለያ እንደገና ንቁ ሆኗል');
        }
      }
      if (next && 'fullName' in next) {
        const oldN = prev && 'fullName' in prev ? String(prev.fullName) : NOT_RECORDED_EN;
        partsEn.push(`name changed from "${oldN}" to "${String(next.fullName)}"`);
        partsAm.push(`ስም ከ"${oldN}" ወደ "${String(next.fullName)}" ተቀይሯል`);
      }
      if (next && 'phone' in next) {
        const oldP = prev && 'phone' in prev ? maskPhone(String(prev.phone)) : NOT_RECORDED_EN;
        const newP = maskPhone(String(next.phone));
        partsEn.push(`phone changed from ${oldP} to ${newP}`);
        partsAm.push(`ስልክ ከ${oldP} ወደ ${newP} ተቀይሯል`);
      }
      if (next && 'email' in next) {
        const oldE = prev && 'email' in prev && prev.email ? String(prev.email) : NOT_RECORDED_EN;
        const newE = next.email ? String(next.email) : NOT_RECORDED_EN;
        partsEn.push(`email changed from ${oldE} to ${newE}`);
        partsAm.push(`ኢሜይል ከ${oldE} ወደ ${newE} ተቀይሯል`);
      }
      if (next && next.passwordChanged === true) {
        partsEn.push('password reset');
        partsAm.push('የይለፍ ቃል ተቀይሯል');
      }

      if (partsEn.length > 0) {
        summaryEn = `${targetName}: ${partsEn.join('; ')} by ${actorName}.`;
        summaryAm = `${targetNameAm}: በ${actorNameAm} ${partsAm.join('፣ ')}።`;
      } else {
        summaryEn = `${actorName} updated staff record for ${targetName}.`;
        summaryAm = `${actorNameAm} የ${targetNameAm}ን የሰራተኛ መረጃ አዘምኗል።`;
      }
    } else if (log.action === 'SUPER_ADMIN_CREATED_BY_SCRIPT') {
      summaryEn = `Bootstrap script created System Admin account for ${targetName}.`;
      summaryAm = `የሲስተም ስክሪፕት ለ${targetNameAm} የስርዓት አስተዳዳሪ መለያ ፈጠረ።`;
    } else if (log.action === 'SUPER_ADMIN_PROFILE_UPDATED') {
      summaryEn = `${actorName} updated their own staff profile.`;
      summaryAm = `${actorNameAm} የራሱን የሰራተኛ መገለጫ አዘምኗል።`;
    } else if (
      log.action === 'SUPER_ADMIN_PASSWORD_UPDATED' ||
      log.action === 'SUPER_ADMIN_PASSWORD_CHANGE_FAILED'
    ) {
      if (log.status === 'FAILURE') {
        summaryEn = `Failed password change attempt on ${actorName}'s account.`;
        summaryAm = `በ${actorNameAm} መለያ ላይ የይለፍ ቃል መቀየር ሙከራ አልተሳካም።`;
      } else {
        summaryEn = `${actorName} changed their staff password.`;
        summaryAm = `${actorNameAm} የይለፍ ቃሉን ቀይሯል።`;
      }
    } else {
      summaryEn = `${actorName} performed ${log.action} on ${targetName}.`;
      summaryAm = `${actorNameAm} በ${targetNameAm} ላይ ${log.action} አከናውኗል።`;
    }

    return {
      id: log.id,
      area: 'STAFF',
      action: log.action,
      actorName,
      actorRole,
      targetId: log.targetId ?? targetAccount?.id ?? null,
      targetName,
      summaryEn,
      summaryAm,
      changes: buildChangesArray(prev, next),
      createdAt: log.createdAt.toISOString(),
    };
  });

  // Apply role, person, and search filters cleanly in memory after formatting
  const roleFilter = query.role?.trim().toUpperCase();
  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredHolders = roleHolders.filter((h) => {
    if (roleFilter && roleFilter !== 'ALL' && h.role !== roleFilter) {
      return false;
    }
    if (
      personFilter &&
      personFilter !== 'ALL' &&
      h.staffId?.toLowerCase() !== personFilter &&
      !h.fullName.toLowerCase().includes(personFilter)
    ) {
      return false;
    }
    if (searchFilter) {
      const hay = `${h.fullName} ${h.maskedPhone ?? ''} ${h.roleLabelEn} ${h.roleLabelAm} ${h.sourceNoteEn}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  const filteredItems = allItems.filter((item) => {
    if (roleFilter && roleFilter !== 'ALL') {
      const targetMatch = item.targetId ? byId.get(item.targetId)?.role === roleFilter : false;
      const diffRoleMatch = item.changes.some(
        (c) =>
          c.field === 'role' &&
          (c.oldValue === ROLE_LABELS[roleFilter as AdminRole]?.en ||
            c.newValue === ROLE_LABELS[roleFilter as AdminRole]?.en),
      );
      if (!targetMatch && !diffRoleMatch) return false;
    }
    if (personFilter && personFilter !== 'ALL') {
      const selectedStaff = byId.get(query.person!.trim());
      const matchTarget = item.targetId?.toLowerCase() === personFilter;
      const matchActorName = selectedStaff
        ? item.actorName.toLowerCase() === selectedStaff.fullName.toLowerCase()
        : item.actorName.toLowerCase().includes(personFilter);
      const matchTargetName = selectedStaff
        ? item.targetName.toLowerCase() === selectedStaff.fullName.toLowerCase()
        : item.targetName.toLowerCase().includes(personFilter);
      if (!matchTarget && !matchActorName && !matchTargetName) return false;
    }
    if (searchFilter) {
      const changesText = item.changes
        .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
        .join(' ');
      const hay = `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${item.targetName} ${changesText}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    roleHolders: filteredHolders,
    items: filteredItems.slice(offset, offset + pageSize),
    people: staffRows.map((s) => ({
      id: s.id,
      label: `${s.fullName} (${ROLE_LABELS[s.role].en})`,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}


const MONEY_FIELD_LABELS: Record<string, { en: string; am: string }> = {
  commissionPercent: { en: 'Commission rate', am: 'የኮሚሽን መጠን' },
  withdrawalsEnabled: { en: 'Driver withdrawals', am: 'የሹፌሮች ገንዘብ ማውጣት' },
  minWithdrawalBirr: { en: 'Minimum withdrawal', am: 'ዝቅተኛ የማውጫ መጠን' },
  maxWithdrawalBirr: { en: 'Maximum withdrawal', am: 'ከፍተኛ የማውጫ መጠን' },
  dailyWithdrawalLimitBirr: {
    en: 'Daily withdrawal limit',
    am: 'ዕለታዊ የማውጫ ገደብ',
  },
  isConfigured: { en: 'Configuration status', am: 'የቅንብር ሁኔታ' },
};

const MONEY_TRACKED_FIELDS = [
  'commissionPercent',
  'withdrawalsEnabled',
  'minWithdrawalBirr',
  'maxWithdrawalBirr',
  'dailyWithdrawalLimitBirr',
] as const;

function parseSummarySegment(segment?: string): Record<string, unknown> | null {
  if (!segment) return null;
  const trimmed = segment.trim();
  if (!trimmed || trimmed === 'unconfigured') return null;

  const parsed: Record<string, unknown> = {};
  const rateMatch = trimmed.match(/rate=([0-9]+(?:\.[0-9]+)?)%/);
  const minMatch = trimmed.match(/min=([0-9]+(?:\.[0-9]+)?)/);
  const maxMatch = trimmed.match(/max=([0-9]+(?:\.[0-9]+)?)/);
  const dailyMatch = trimmed.match(/daily=([0-9]+(?:\.[0-9]+)?)/);
  const withdrawalsMatch = trimmed.match(/withdrawals=(true|false)/);

  if (rateMatch) parsed.commissionPercent = Number(rateMatch[1]).toFixed(2);
  if (minMatch) parsed.minWithdrawalBirr = Number(minMatch[1]).toFixed(2);
  if (maxMatch) parsed.maxWithdrawalBirr = Number(maxMatch[1]).toFixed(2);
  if (dailyMatch) parsed.dailyWithdrawalLimitBirr = Number(dailyMatch[1]).toFixed(2);
  if (withdrawalsMatch) parsed.withdrawalsEnabled = withdrawalsMatch[1] === 'true';

  return Object.keys(parsed).length > 0 ? parsed : null;
}

function parseMoneyDetailsFallback(details?: string | null): {
  prev: Record<string, unknown> | null;
  next: Record<string, unknown> | null;
  reason: string | null;
} {
  if (!details) return { prev: null, next: null, reason: null };

  let mainPart = details;
  let reason: string | null = null;
  const reasonIdx = details.indexOf(' | reason=');
  if (reasonIdx !== -1) {
    mainPart = details.slice(0, reasonIdx);
    const extracted = details.slice(reasonIdx + ' | reason='.length).trim();
    reason = extracted || null;
  }

  const arrowIdx = mainPart.indexOf(' -> ');
  if (arrowIdx === -1) {
    return {
      prev: null,
      next: parseSummarySegment(mainPart),
      reason,
    };
  }

  const prevPart = mainPart.slice(0, arrowIdx);
  const nextPart = mainPart.slice(arrowIdx + 4);
  return {
    prev: parseSummarySegment(prevPart),
    next: parseSummarySegment(nextPart),
    reason,
  };
}

function formatMoneyValue(
  field: string,
  val: unknown,
  lang: 'en' | 'am',
): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  if (field === 'commissionPercent') {
    const num = Number(val);
    if (!Number.isFinite(num)) {
      return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
    }
    return `${num.toFixed(2)}%`;
  }
  if (
    field === 'minWithdrawalBirr' ||
    field === 'maxWithdrawalBirr' ||
    field === 'dailyWithdrawalLimitBirr'
  ) {
    const num = Number(val);
    if (!Number.isFinite(num)) {
      return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
    }
    return `${num.toFixed(2)} ${lang === 'am' ? 'ብር' : 'Birr'}`;
  }
  if (field === 'withdrawalsEnabled') {
    if (val === true) return lang === 'am' ? 'ተፈቅዷል' : 'Enabled';
    if (val === false) return lang === 'am' ? 'ታግዷል' : 'Paused';
  }
  if (field === 'isConfigured') {
    if (val === true) return lang === 'am' ? 'ተዋቅሯል' : 'Configured';
    if (val === false) return lang === 'am' ? 'አልተዋቀረም' : 'Unconfigured';
  }
  return String(val);
}

function buildMoneyChanges(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): HistoryChangeDiff[] {
  const out: HistoryChangeDiff[] = [];

  for (const field of MONEY_TRACKED_FIELDS) {
    const hasNext = next !== null && field in next;
    const hasPrev = prev !== null && field in prev;
    if (!hasNext && !hasPrev) continue;

    const oldRaw = hasPrev ? prev![field] : null;
    const newRaw = hasNext ? next![field] : null;
    if (JSON.stringify(oldRaw) === JSON.stringify(newRaw)) continue;

    const meta = MONEY_FIELD_LABELS[field];
    out.push({
      field,
      labelEn: meta.en,
      labelAm: meta.am,
      oldValue: formatMoneyValue(field, oldRaw, 'en'),
      newValue: formatMoneyValue(field, newRaw, 'en'),
    });
  }

  return out;
}

function buildMoneySentence(
  actorName: string,
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
  reason: string | null,
): { summaryEn: string; summaryAm: string } {
  const partsEn: string[] = [];
  const partsAm: string[] = [];

  for (const field of MONEY_TRACKED_FIELDS) {
    const hasNext = next !== null && field in next;
    const hasPrev = prev !== null && field in prev;
    if (!hasNext && !hasPrev) continue;

    const oldRaw = hasPrev ? prev![field] : null;
    const newRaw = hasNext ? next![field] : null;
    if (JSON.stringify(oldRaw) === JSON.stringify(newRaw)) continue;

    const meta = MONEY_FIELD_LABELS[field];
    const oldEn = formatMoneyValue(field, oldRaw, 'en');
    const newEn = formatMoneyValue(field, newRaw, 'en');
    const oldAm = formatMoneyValue(field, oldRaw, 'am');
    const newAm = formatMoneyValue(field, newRaw, 'am');

    partsEn.push(`${meta.en} changed from ${oldEn} to ${newEn}`);
    partsAm.push(`${meta.am} ከ${oldAm} ወደ ${newAm} ተቀይሯል`);
  }

  let summaryEn =
    partsEn.length > 0
      ? `${partsEn.join('; ')} by ${actorName}.`
      : `Money settings updated by ${actorName}.`;
  let summaryAm =
    partsAm.length > 0
      ? `${partsAm.join('፣ ')} በ${actorName}።`
      : `የገንዘብ ቅንብር በ${actorName} ተሻሽሏል።`;

  if (reason) {
    summaryEn += ` Reason: ${reason}.`;
    summaryAm += ` ምክንያት፡ ${reason}።`;
  }

  return { summaryEn, summaryAm };
}

export async function getMoneySettingsHistory(
  query: MoneySettingsHistoryQuery,
): Promise<MoneySettingsHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  const { byKey } = buildStaffLookupMaps(staffRows);

  const [allMoneyLogs, currentConfig] = await Promise.all([
    prisma.auditLog.findMany({
      where: {
        OR: [
          { action: 'COMMISSION_CONFIG_UPDATED' },
          { targetType: 'COMMISSION_CONFIG' },
        ],
        status: 'SUCCESS',
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
    prisma.commissionConfig.findFirst({
      include: {
        updatedBy: {
          select: { id: true, fullName: true, phone: true, role: true },
        },
      },
    }),
  ]);

  const resolveActor = (actorId?: string | null) => {
    if (!actorId) {
      return { name: NOT_RECORDED_EN, role: null as AdminRole | null, staffId: null as string | null };
    }
    const found = byKey.get(actorId) ?? byKey.get(actorId.toLowerCase());
    if (found) {
      return { name: found.fullName, role: found.role, staffId: found.id };
    }
    return { name: maskPhone(actorId), role: null as AdminRole | null, staffId: null as string | null };
  };

  // Build chronological effective periods (carrying forward unchanged fields)
  const periodsAsc: MoneyConfigPeriodRecord[] = [];
  let runningState: {
    commissionPercent: string | null;
    withdrawalsEnabled: boolean | null;
    minWithdrawalBirr: string | null;
    maxWithdrawalBirr: string | null;
    dailyWithdrawalLimitBirr: string | null;
  } = {
    commissionPercent: null,
    withdrawalsEnabled: null,
    minWithdrawalBirr: null,
    maxWithdrawalBirr: null,
    dailyWithdrawalLimitBirr: null,
  };

  for (let i = 0; i < allMoneyLogs.length; i++) {
    const log = allMoneyLogs[i];
    const nextLog = allMoneyLogs[i + 1];
    const actor = resolveActor(log.actorId);
    const parsedNew = parseJsonRecord(log.newValues);
    const detailsFallback = parseMoneyDetailsFallback(log.details);

    const mergedNext: Record<string, unknown> = {
      ...(detailsFallback.next ?? {}),
      ...(parsedNew ?? {}),
    };

    const nextRate =
      'commissionPercent' in mergedNext && mergedNext.commissionPercent !== null
        ? Number(mergedNext.commissionPercent)
        : null;
    if (nextRate !== null && Number.isFinite(nextRate)) {
      runningState.commissionPercent = `${nextRate.toFixed(2)}%`;
    }

    if ('withdrawalsEnabled' in mergedNext && typeof mergedNext.withdrawalsEnabled === 'boolean') {
      runningState.withdrawalsEnabled = mergedNext.withdrawalsEnabled;
    }

    const nextMin =
      'minWithdrawalBirr' in mergedNext && mergedNext.minWithdrawalBirr !== null
        ? Number(mergedNext.minWithdrawalBirr)
        : null;
    if (nextMin !== null && Number.isFinite(nextMin)) {
      runningState.minWithdrawalBirr = `${nextMin.toFixed(2)} Birr`;
    }

    const nextMax =
      'maxWithdrawalBirr' in mergedNext && mergedNext.maxWithdrawalBirr !== null
        ? Number(mergedNext.maxWithdrawalBirr)
        : null;
    if (nextMax !== null && Number.isFinite(nextMax)) {
      runningState.maxWithdrawalBirr = `${nextMax.toFixed(2)} Birr`;
    }

    const nextDaily =
      'dailyWithdrawalLimitBirr' in mergedNext &&
      mergedNext.dailyWithdrawalLimitBirr !== null
        ? Number(mergedNext.dailyWithdrawalLimitBirr)
        : null;
    if (nextDaily !== null && Number.isFinite(nextDaily)) {
      runningState.dailyWithdrawalLimitBirr = `${nextDaily.toFixed(2)} Birr`;
    }

    const reasonRaw =
      typeof parsedNew?.reason === 'string' && parsedNew.reason.trim()
        ? parsedNew.reason.trim()
        : detailsFallback.reason;

    periodsAsc.push({
      id: `${log.id}-period`,
      commissionPercent: runningState.commissionPercent ?? NOT_RECORDED_EN,
      withdrawalsEnabled: runningState.withdrawalsEnabled,
      minWithdrawalBirr: runningState.minWithdrawalBirr ?? NOT_RECORDED_EN,
      maxWithdrawalBirr: runningState.maxWithdrawalBirr ?? NOT_RECORDED_EN,
      dailyWithdrawalLimitBirr: runningState.dailyWithdrawalLimitBirr ?? NOT_RECORDED_EN,
      changedByName: actor.name,
      reason: reasonRaw ?? null,
      appliedFrom: log.createdAt.toISOString(),
      appliedUntil: nextLog ? nextLog.createdAt.toISOString() : null,
      isCurrent: !nextLog,
    });
  }

  // Fallback if CommissionConfig is configured without any prior audit rows
  if (periodsAsc.length === 0 && currentConfig?.isConfigured) {
    periodsAsc.push({
      id: `${currentConfig.id}-current`,
      commissionPercent: `${Number(currentConfig.commissionPercent).toFixed(2)}%`,
      withdrawalsEnabled: currentConfig.withdrawalsEnabled,
      minWithdrawalBirr: `${Number(currentConfig.minWithdrawalBirr).toFixed(2)} Birr`,
      maxWithdrawalBirr: `${Number(currentConfig.maxWithdrawalBirr).toFixed(2)} Birr`,
      dailyWithdrawalLimitBirr: `${Number(currentConfig.dailyWithdrawalLimitBirr).toFixed(2)} Birr`,
      changedByName: currentConfig.updatedBy?.fullName ?? NOT_RECORDED_EN,
      reason: null,
      appliedFrom: currentConfig.updatedAt ? currentConfig.updatedAt.toISOString() : null,
      appliedUntil: null,
      isCurrent: true,
    });
  }

  // Query audit rows newest-first for timeline (respecting date range if supplied)
  const dateWhere = buildDateWhere(query);
  const timelineWhere: Prisma.AuditLogWhereInput = {
    OR: [
      { action: 'COMMISSION_CONFIG_UPDATED' },
      { targetType: 'COMMISSION_CONFIG' },
    ],
  };
  if (dateWhere) {
    timelineWhere.createdAt = dateWhere;
  }

  const timelineLogs = await prisma.auditLog.findMany({
    where: timelineWhere,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const allItems: Array<ReadableHistoryItem & { _actorStaffId: string | null }> = [];
  const peopleMap = new Map<string, string>();

  for (const log of timelineLogs) {
    const actor = resolveActor(log.actorId);
    if (actor.staffId) {
      const roleLabel = actor.role ? ROLE_LABELS[actor.role].en : '';
      peopleMap.set(
        actor.staffId,
        roleLabel ? `${actor.name} (${roleLabel})` : actor.name,
      );
    }

    const parsedPrev = parseJsonRecord(log.previousValues);
    const parsedNext = parseJsonRecord(log.newValues);
    const detailsFallback = parseMoneyDetailsFallback(log.details);

    const prevObj = parsedPrev ?? detailsFallback.prev;
    const nextObj = parsedNext ?? detailsFallback.next;
    const reasonRaw =
      typeof parsedNext?.reason === 'string' && parsedNext.reason.trim()
        ? parsedNext.reason.trim()
        : detailsFallback.reason;

    const changes = buildMoneyChanges(prevObj, nextObj);
    const { summaryEn, summaryAm } = buildMoneySentence(
      actor.name,
      prevObj,
      nextObj,
      reasonRaw ?? null,
    );

    allItems.push({
      id: log.id,
      area: 'MONEY_SETTINGS',
      action: log.action,
      actorName: actor.name,
      actorRole: actor.role,
      targetId: log.targetId ?? null,
      targetName: 'Commission & Withdrawal Settings',
      summaryEn,
      summaryAm,
      changes,
      createdAt: log.createdAt.toISOString(),
      _actorStaffId: actor.staffId,
    });
  }

  // Also expose Finance & CEO staff in person filter even before their first change
  for (const s of staffRows) {
    if (s.role === AdminRole.FINANCE || s.role === AdminRole.CEO) {
      if (!peopleMap.has(s.id)) {
        peopleMap.set(s.id, `${s.fullName} (${ROLE_LABELS[s.role].en})`);
      }
    }
  }

  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredItems = allItems
    .filter((item) => {
      if (personFilter && personFilter !== 'all') {
        const selectedStaff = staffRows.find(
          (s) => s.id.toLowerCase() === personFilter,
        );
        const matchStaffId = item._actorStaffId?.toLowerCase() === personFilter;
        const matchName = selectedStaff
          ? item.actorName.toLowerCase() === selectedStaff.fullName.toLowerCase()
          : item.actorName.toLowerCase().includes(personFilter);
        if (!matchStaffId && !matchName) return false;
      }
      if (searchFilter) {
        const changesText = item.changes
          .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
          .join(' ');
        const hay =
          `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${changesText}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map(({ _actorStaffId: _ignored, ...rest }) => rest);

  const periodsNewestFirst = [...periodsAsc].reverse().filter((period) => {
    if (personFilter && personFilter !== 'all') {
      const selectedStaff = staffRows.find(
        (s) => s.id.toLowerCase() === personFilter,
      );
      if (selectedStaff) {
        if (period.changedByName.toLowerCase() !== selectedStaff.fullName.toLowerCase()) {
          return false;
        }
      } else if (!period.changedByName.toLowerCase().includes(personFilter)) {
        return false;
      }
    }
    if (searchFilter) {
      const hay =
        `${period.commissionPercent} ${period.minWithdrawalBirr} ${period.maxWithdrawalBirr} ${period.dailyWithdrawalLimitBirr} ${period.changedByName} ${period.reason ?? ''}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    periods: periodsNewestFirst,
    items: filteredItems.slice(offset, offset + pageSize),
    people: Array.from(peopleMap.entries()).map(([id, label]) => ({
      id,
      label,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}


const SYSTEM_FIELD_LABELS: Record<
  string,
  { en: string; am: string; category: 'MAINTENANCE' | 'SECURITY' | 'GENERAL' }
> = {
  maintenanceMode: {
    en: 'Maintenance mode',
    am: 'የጥገና ሁኔታ',
    category: 'MAINTENANCE',
  },
  requireMfaForStaff: {
    en: 'Staff MFA policy',
    am: 'የሰራተኞች ሁለተኛ ማረጋገጫ (MFA)',
    category: 'SECURITY',
  },
  minPasswordLength: {
    en: 'Minimum password length',
    am: 'ዝቅተኛ የይለፍ ቃል ርዝመት',
    category: 'SECURITY',
  },
  maxFailedLoginAttempts: {
    en: 'Max failed logins',
    am: 'ከፍተኛ የተሳሳተ መግቢያ ሙከራ',
    category: 'SECURITY',
  },
  sessionTimeoutMinutes: {
    en: 'Session timeout',
    am: 'የቆይታ ገደብ',
    category: 'SECURITY',
  },
  appName: {
    en: 'App name',
    am: 'የመተግበሪያ ስም',
    category: 'GENERAL',
  },
  supportEmail: {
    en: 'Support email',
    am: 'የድጋፍ ኢሜይል',
    category: 'GENERAL',
  },
  defaultLanguage: {
    en: 'Default language',
    am: 'ነባሪ ቋንቋ',
    category: 'GENERAL',
  },
};

const SYSTEM_TRACKED_FIELDS = [
  'maintenanceMode',
  'requireMfaForStaff',
  'minPasswordLength',
  'maxFailedLoginAttempts',
  'sessionTimeoutMinutes',
  'appName',
  'supportEmail',
  'defaultLanguage',
] as const;

function parseSystemDetailsFallback(
  details?: string | null,
): Record<string, unknown> | null {
  if (!details) return null;
  const parsed: Record<string, unknown> = {};

  const appMatch = details.match(/\bapp=([^\s]+)/);
  const langMatch = details.match(/\blang=(EN|AM)\b/);
  const maintMatch = details.match(/\bmaintenance=(true|false)\b/);
  const mfaMatch = details.match(/\bmfa=(true|false)\b/);
  const minPwMatch = details.match(/\bminPw=(\d+)\b/);
  const maxFailMatch = details.match(/\bmaxFail=(\d+)\b/);
  const sessionMinMatch = details.match(/\bsessionMin=(\d+)\b/);

  if (appMatch) parsed.appName = appMatch[1];
  if (langMatch) parsed.defaultLanguage = langMatch[1];
  if (maintMatch) parsed.maintenanceMode = maintMatch[1] === 'true';
  if (mfaMatch) parsed.requireMfaForStaff = mfaMatch[1] === 'true';
  if (minPwMatch) parsed.minPasswordLength = Number(minPwMatch[1]);
  if (maxFailMatch) parsed.maxFailedLoginAttempts = Number(maxFailMatch[1]);
  if (sessionMinMatch) parsed.sessionTimeoutMinutes = Number(sessionMinMatch[1]);

  return Object.keys(parsed).length > 0 ? parsed : null;
}

function formatSystemValue(
  field: string,
  val: unknown,
  lang: 'en' | 'am',
): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  if (field === 'maintenanceMode') {
    if (val === true) return lang === 'am' ? 'በርቷል (ጥገና)' : 'Enabled';
    if (val === false) return lang === 'am' ? 'ጠፍቷል (መደበኛ)' : 'Disabled';
  }
  if (field === 'requireMfaForStaff') {
    if (val === true) return lang === 'am' ? 'ግዴታ' : 'Required';
    if (val === false) return lang === 'am' ? 'አማራጭ' : 'Optional';
  }
  if (field === 'defaultLanguage') {
    if (val === 'EN') return lang === 'am' ? 'እንግሊዝኛ (EN)' : 'English (EN)';
    if (val === 'AM') return lang === 'am' ? 'አማርኛ (AM)' : 'Amharic (AM)';
  }
  if (field === 'minPasswordLength') {
    const n = Number(val);
    if (!Number.isFinite(n)) return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
    return lang === 'am' ? `${n} ቁምፊዎች` : `${n} characters`;
  }
  if (field === 'maxFailedLoginAttempts') {
    const n = Number(val);
    if (!Number.isFinite(n)) return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
    return lang === 'am' ? `${n} ሙከራዎች` : `${n} attempts`;
  }
  if (field === 'sessionTimeoutMinutes') {
    const n = Number(val);
    if (!Number.isFinite(n)) return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
    return lang === 'am' ? `${n} ደቂቃ` : `${n} min`;
  }
  return String(val);
}

function buildSystemChanges(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): HistoryChangeDiff[] {
  const out: HistoryChangeDiff[] = [];

  for (const field of SYSTEM_TRACKED_FIELDS) {
    const hasNext = next !== null && field in next;
    const hasPrev = prev !== null && field in prev;
    if (!hasNext && !hasPrev) continue;

    const oldRaw = hasPrev ? prev![field] : null;
    const newRaw = hasNext ? next![field] : null;
    if (JSON.stringify(oldRaw) === JSON.stringify(newRaw)) continue;

    const meta = SYSTEM_FIELD_LABELS[field];
    out.push({
      field,
      labelEn: meta.en,
      labelAm: meta.am,
      oldValue: formatSystemValue(field, oldRaw, 'en'),
      newValue: formatSystemValue(field, newRaw, 'en'),
    });
  }

  return out;
}

function buildSystemSentence(
  actorName: string,
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): { summaryEn: string; summaryAm: string } {
  const partsEn: string[] = [];
  const partsAm: string[] = [];

  for (const field of SYSTEM_TRACKED_FIELDS) {
    const hasNext = next !== null && field in next;
    const hasPrev = prev !== null && field in prev;
    if (!hasNext && !hasPrev) continue;

    const oldRaw = hasPrev ? prev![field] : null;
    const newRaw = hasNext ? next![field] : null;
    if (JSON.stringify(oldRaw) === JSON.stringify(newRaw)) continue;

    const meta = SYSTEM_FIELD_LABELS[field];
    const oldEn = formatSystemValue(field, oldRaw, 'en');
    const newEn = formatSystemValue(field, newRaw, 'en');
    const oldAm = formatSystemValue(field, oldRaw, 'am');
    const newAm = formatSystemValue(field, newRaw, 'am');

    partsEn.push(`${meta.en} changed from ${oldEn} to ${newEn}`);
    partsAm.push(`${meta.am} ከ${oldAm} ወደ ${newAm} ተቀይሯል`);
  }

  const summaryEn =
    partsEn.length > 0
      ? `${partsEn.join('; ')} by ${actorName}.`
      : `System settings updated by ${actorName}.`;
  const summaryAm =
    partsAm.length > 0
      ? `${partsAm.join('፣ ')} በ${actorName}።`
      : `የስርዓት ቅንብር በ${actorName} ተሻሽሏል።`;

  return { summaryEn, summaryAm };
}

export async function getSystemSettingsHistory(
  query: SystemSettingsHistoryQuery,
): Promise<SystemSettingsHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  const { byId, byKey } = buildStaffLookupMaps(staffRows);

  const [allSystemLogs, currentSetting] = await Promise.all([
    prisma.auditLog.findMany({
      where: {
        OR: [
          { action: 'SYSTEM_SETTINGS_UPDATED' },
          { targetType: 'SYSTEM_SETTING' },
        ],
        status: 'SUCCESS',
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
    prisma.systemSetting.findUnique({ where: { id: 'default' } }),
  ]);

  const resolveActor = (actorId?: string | null) => {
    if (!actorId) {
      return {
        name: NOT_RECORDED_EN,
        role: null as AdminRole | null,
        staffId: null as string | null,
      };
    }
    const found = byKey.get(actorId) ?? byKey.get(actorId.toLowerCase());
    if (found) {
      return { name: found.fullName, role: found.role, staffId: found.id };
    }
    return {
      name: maskPhone(actorId),
      role: null as AdminRole | null,
      staffId: null as string | null,
    };
  };

  const periodsAsc: SystemSettingPeriodRecord[] = [];
  const runningState: {
    appName: string | null;
    supportEmail: string | null;
    defaultLanguage: string | null;
    maintenanceMode: boolean | null;
    requireMfaForStaff: boolean | null;
    minPasswordLength: number | null;
    maxFailedLoginAttempts: number | null;
    sessionTimeoutMinutes: number | null;
  } = {
    appName: null,
    supportEmail: null,
    defaultLanguage: null,
    maintenanceMode: null,
    requireMfaForStaff: null,
    minPasswordLength: null,
    maxFailedLoginAttempts: null,
    sessionTimeoutMinutes: null,
  };

  for (let i = 0; i < allSystemLogs.length; i++) {
    const log = allSystemLogs[i];
    const nextLog = allSystemLogs[i + 1];
    const actor = resolveActor(log.actorId);
    const parsedNew = parseJsonRecord(log.newValues);
    const detailsFallback = parseSystemDetailsFallback(log.details);

    const mergedNext: Record<string, unknown> = {
      ...(detailsFallback ?? {}),
      ...(parsedNew ?? {}),
    };

    if (typeof mergedNext.appName === 'string' && mergedNext.appName.trim()) {
      runningState.appName = mergedNext.appName.trim();
    }
    if (typeof mergedNext.supportEmail === 'string' && mergedNext.supportEmail.trim()) {
      runningState.supportEmail = mergedNext.supportEmail.trim();
    }
    if (mergedNext.defaultLanguage === 'EN' || mergedNext.defaultLanguage === 'AM') {
      runningState.defaultLanguage = mergedNext.defaultLanguage;
    }
    if (typeof mergedNext.maintenanceMode === 'boolean') {
      runningState.maintenanceMode = mergedNext.maintenanceMode;
    }
    if (typeof mergedNext.requireMfaForStaff === 'boolean') {
      runningState.requireMfaForStaff = mergedNext.requireMfaForStaff;
    }
    if (
      'minPasswordLength' in mergedNext &&
      Number.isFinite(Number(mergedNext.minPasswordLength))
    ) {
      runningState.minPasswordLength = Number(mergedNext.minPasswordLength);
    }
    if (
      'maxFailedLoginAttempts' in mergedNext &&
      Number.isFinite(Number(mergedNext.maxFailedLoginAttempts))
    ) {
      runningState.maxFailedLoginAttempts = Number(mergedNext.maxFailedLoginAttempts);
    }
    if (
      'sessionTimeoutMinutes' in mergedNext &&
      Number.isFinite(Number(mergedNext.sessionTimeoutMinutes))
    ) {
      runningState.sessionTimeoutMinutes = Number(mergedNext.sessionTimeoutMinutes);
    }

    periodsAsc.push({
      id: `${log.id}-period`,
      appName: runningState.appName ?? NOT_RECORDED_EN,
      supportEmail: runningState.supportEmail ?? NOT_RECORDED_EN,
      defaultLanguage: runningState.defaultLanguage ?? NOT_RECORDED_EN,
      maintenanceMode: runningState.maintenanceMode,
      requireMfaForStaff: runningState.requireMfaForStaff,
      minPasswordLength:
        runningState.minPasswordLength !== null
          ? `${runningState.minPasswordLength} chars`
          : NOT_RECORDED_EN,
      maxFailedLoginAttempts:
        runningState.maxFailedLoginAttempts !== null
          ? `${runningState.maxFailedLoginAttempts} tries`
          : NOT_RECORDED_EN,
      sessionTimeoutMinutes:
        runningState.sessionTimeoutMinutes !== null
          ? `${runningState.sessionTimeoutMinutes} min`
          : NOT_RECORDED_EN,
      changedByName: actor.name,
      appliedFrom: log.createdAt.toISOString(),
      appliedUntil: nextLog ? nextLog.createdAt.toISOString() : null,
      isCurrent: !nextLog,
    });
  }

  // Fallback if SystemSetting row exists without audit history yet
  if (periodsAsc.length === 0 && currentSetting) {
    const updater = currentSetting.updatedById
      ? byId.get(currentSetting.updatedById)
      : undefined;
    periodsAsc.push({
      id: `${currentSetting.id}-current`,
      appName: currentSetting.appName,
      supportEmail: currentSetting.supportEmail,
      defaultLanguage: currentSetting.defaultLanguage,
      maintenanceMode: currentSetting.maintenanceMode,
      requireMfaForStaff: currentSetting.requireMfaForStaff,
      minPasswordLength: `${currentSetting.minPasswordLength} chars`,
      maxFailedLoginAttempts: `${currentSetting.maxFailedLoginAttempts} tries`,
      sessionTimeoutMinutes: `${currentSetting.sessionTimeoutMinutes} min`,
      changedByName: updater?.fullName ?? NOT_RECORDED_EN,
      appliedFrom: currentSetting.updatedAt
        ? currentSetting.updatedAt.toISOString()
        : null,
      appliedUntil: null,
      isCurrent: true,
    });
  }

  const dateWhere = buildDateWhere(query);
  const timelineWhere: Prisma.AuditLogWhereInput = {
    OR: [
      { action: 'SYSTEM_SETTINGS_UPDATED' },
      { targetType: 'SYSTEM_SETTING' },
    ],
    status: 'SUCCESS',
  };
  if (dateWhere) {
    timelineWhere.createdAt = dateWhere;
  }

  const timelineLogs = await prisma.auditLog.findMany({
    where: timelineWhere,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const allItems: Array<ReadableHistoryItem & { _actorStaffId: string | null }> = [];
  const peopleMap = new Map<string, string>();

  for (const log of timelineLogs) {
    const actor = resolveActor(log.actorId);
    if (actor.staffId) {
      const roleLabel = actor.role ? ROLE_LABELS[actor.role].en : '';
      peopleMap.set(
        actor.staffId,
        roleLabel ? `${actor.name} (${roleLabel})` : actor.name,
      );
    }

    const parsedPrev = parseJsonRecord(log.previousValues);
    const parsedNext = parseJsonRecord(log.newValues);
    const detailsFallback = parseSystemDetailsFallback(log.details);

    const prevObj = parsedPrev ?? null;
    const nextObj = parsedNext ?? detailsFallback;

    const changes = buildSystemChanges(prevObj, nextObj);
    const { summaryEn, summaryAm } = buildSystemSentence(
      actor.name,
      prevObj,
      nextObj,
    );

    allItems.push({
      id: log.id,
      area: 'SYSTEM_SETTINGS',
      action: log.action,
      actorName: actor.name,
      actorRole: actor.role,
      targetId: log.targetId ?? 'default',
      targetName: 'System Settings',
      summaryEn,
      summaryAm,
      changes,
      createdAt: log.createdAt.toISOString(),
      _actorStaffId: actor.staffId,
    });
  }

  // Expose System Admins in person filter even before a recorded update
  for (const s of staffRows) {
    if (s.role === AdminRole.SUPER_ADMIN || s.role === AdminRole.CEO) {
      if (s.role === AdminRole.SUPER_ADMIN && !peopleMap.has(s.id)) {
        peopleMap.set(s.id, `${s.fullName} (${ROLE_LABELS[s.role].en})`);
      }
    }
  }

  const categoryFilter = (query.category ?? 'ALL').toUpperCase();
  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredItems = allItems
    .filter((item) => {
      if (
        categoryFilter === 'MAINTENANCE' ||
        categoryFilter === 'SECURITY' ||
        categoryFilter === 'GENERAL'
      ) {
        const hasCat = item.changes.some(
          (c) => SYSTEM_FIELD_LABELS[c.field]?.category === categoryFilter,
        );
        if (!hasCat) return false;
      }
      if (personFilter && personFilter !== 'all') {
        const selectedStaff = staffRows.find(
          (s) => s.id.toLowerCase() === personFilter,
        );
        const matchStaffId = item._actorStaffId?.toLowerCase() === personFilter;
        const matchName = selectedStaff
          ? item.actorName.toLowerCase() === selectedStaff.fullName.toLowerCase()
          : item.actorName.toLowerCase().includes(personFilter);
        if (!matchStaffId && !matchName) return false;
      }
      if (searchFilter) {
        const changesText = item.changes
          .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
          .join(' ');
        const hay =
          `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${changesText}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map(({ _actorStaffId: _ignored, ...rest }) => rest);

  const periodsNewestFirst = [...periodsAsc].reverse().filter((period) => {
    if (personFilter && personFilter !== 'all') {
      const selectedStaff = staffRows.find(
        (s) => s.id.toLowerCase() === personFilter,
      );
      if (selectedStaff) {
        if (period.changedByName.toLowerCase() !== selectedStaff.fullName.toLowerCase()) {
          return false;
        }
      } else if (!period.changedByName.toLowerCase().includes(personFilter)) {
        return false;
      }
    }
    if (searchFilter) {
      const hay =
        `${period.appName} ${period.supportEmail} ${period.defaultLanguage} ${period.changedByName}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    periods: periodsNewestFirst,
    items: filteredItems.slice(offset, offset + pageSize),
    people: Array.from(peopleMap.entries()).map(([id, label]) => ({
      id,
      label,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}


const DRIVER_HISTORY_ACTIONS = [
  'DRIVER_REGISTERED',
  'DRIVER_PHONE_VERIFIED',
  'DRIVER_VERIFIED',
  'DRIVER_UNVERIFIED',
  'DRIVER_UPDATED',
  'DRIVER_DEACTIVATED',
  'DRIVER_REACTIVATED',
  'DRIVER_PAYOUT_ACCOUNT_UPDATED',
  'DRIVER_PROFILE_UPDATED',
];

const DRIVER_FIELD_LABELS: Record<
  string,
  { en: string; am: string; eventType: DriverHistoryEventFilter }
> = {
  isVerified: {
    en: 'Verification status',
    am: 'የማረጋገጫ ሁኔታ',
    eventType: 'VERIFICATION',
  },
  isSuspended: {
    en: 'Account suspension',
    am: 'የመለያ እገዳ',
    eventType: 'SUSPENSION',
  },
  suspendedReason: {
    en: 'Reason',
    am: 'ምክንያት',
    eventType: 'SUSPENSION',
  },
  payoutAccountType: {
    en: 'Payout provider',
    am: 'የክፍያ አገልግሎት',
    eventType: 'PAYOUT',
  },
  payoutAccountNumber: {
    en: 'Payout account',
    am: 'የክፍያ መለያ ቁጥር',
    eventType: 'PAYOUT',
  },
  payoutAccountName: {
    en: 'Payout holder name',
    am: 'የክፍያ ተቀባይ ስም',
    eventType: 'PAYOUT',
  },
  fullName: {
    en: 'Driver name',
    am: 'የሹፌር ስም',
    eventType: 'PROFILE',
  },
  phone: {
    en: 'Phone',
    am: 'ስልክ',
    eventType: 'PROFILE',
  },
  carModel: {
    en: 'Vehicle model',
    am: 'የተሽከርካሪ ዓይነት',
    eventType: 'PROFILE',
  },
  seatCount: {
    en: 'Number of seats',
    am: 'የመቀመጫ ብዛት',
    eventType: 'PROFILE',
  },
  plateNumber: {
    en: 'Plate number',
    am: 'የሰሌዳ ቁጥር',
    eventType: 'PROFILE',
  },
  agentCode: {
    en: 'Agent code',
    am: 'የወኪል ኮድ',
    eventType: 'PROFILE',
  },
  driverCode: {
    en: 'Driver code',
    am: 'የሹፌር ኮድ',
    eventType: 'REGISTRATION',
  },
};

function formatDriverFieldValue(
  field: string,
  val: unknown,
  lang: 'en' | 'am',
): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  if (field === 'isVerified') {
    if (val === true) return lang === 'am' ? 'የተረጋገጠ' : 'Verified';
    if (val === false) return lang === 'am' ? 'ያልተረጋገጠ' : 'Unverified';
  }
  if (field === 'isSuspended') {
    if (val === true) return lang === 'am' ? 'የታገደ' : 'Suspended';
    if (val === false) return lang === 'am' ? 'ንቁ' : 'Active';
  }
  if (field === 'phone') {
    return maskPhone(String(val));
  }
  if (field === 'payoutAccountNumber') {
    return maskAccountNumber(String(val));
  }
  return String(val);
}

function classifyDriverEvent(
  action: string,
  changes: HistoryChangeDiff[],
): DriverHistoryEventFilter {
  if (action === 'DRIVER_REGISTERED') return 'REGISTRATION';
  if (
    action === 'DRIVER_PHONE_VERIFIED' ||
    action === 'DRIVER_VERIFIED' ||
    action === 'DRIVER_UNVERIFIED'
  ) {
    return 'VERIFICATION';
  }
  if (action === 'DRIVER_DEACTIVATED' || action === 'DRIVER_REACTIVATED') {
    return 'SUSPENSION';
  }
  if (action === 'DRIVER_PAYOUT_ACCOUNT_UPDATED') {
    return 'PAYOUT';
  }
  if (changes.some((c) => c.field === 'payoutAccountNumber' || c.field === 'payoutAccountType')) {
    return 'PAYOUT';
  }
  if (changes.some((c) => c.field === 'isSuspended')) {
    return 'SUSPENSION';
  }
  if (changes.some((c) => c.field === 'isVerified')) {
    return 'VERIFICATION';
  }
  return 'PROFILE';
}

function buildDriverChanges(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
  excludeFields: string[] = [],
): HistoryChangeDiff[] {
  const keys = Array.from(
    new Set([...Object.keys(prev ?? {}), ...Object.keys(next ?? {})]),
  );
  const out: HistoryChangeDiff[] = [];

  for (const field of keys) {
    if (excludeFields.includes(field)) continue;
    const meta = DRIVER_FIELD_LABELS[field];
    if (!meta) continue;

    const oldRaw = prev && field in prev ? prev[field] : null;
    const newRaw = next && field in next ? next[field] : null;
    if (JSON.stringify(oldRaw) === JSON.stringify(newRaw)) continue;

    out.push({
      field,
      labelEn: meta.en,
      labelAm: meta.am,
      oldValue: formatDriverFieldValue(field, oldRaw, 'en'),
      newValue: formatDriverFieldValue(field, newRaw, 'en'),
    });
  }

  return out;
}

function buildDriverSentence(params: {
  action: string;
  actorName: string;
  driverName: string;
  driverCode: string;
  prev: Record<string, unknown> | null;
  next: Record<string, unknown> | null;
  changes: HistoryChangeDiff[];
  details?: string | null;
}): { summaryEn: string; summaryAm: string } {
  const { action, actorName, driverName, driverCode, prev, next, changes, details } =
    params;
  const driverLabel = driverCode ? `${driverName} (#${driverCode})` : driverName;

  if (action === 'DRIVER_REGISTERED') {
    const carModel =
      typeof next?.carModel === 'string' && next.carModel ? next.carModel : null;
    const extra = carModel ? ` (${carModel})` : '';
    return {
      summaryEn: `Driver ${driverLabel}${extra} registered (${actorName === NOT_RECORDED_EN ? `registrar: ${NOT_RECORDED_EN}` : `by ${actorName}`}).`,
      summaryAm: `ሹፌር ${driverLabel}${extra} ተመዝግቧል (${actorName === NOT_RECORDED_EN ? `የመዘገበው፡ ${NOT_RECORDED_AM}` : `በ${actorName}`})።`,
    };
  }

  if (action === 'DRIVER_PHONE_VERIFIED') {
    return {
      summaryEn: `Driver ${driverLabel} verified phone OTP (${actorName}).`,
      summaryAm: `ሹፌር ${driverLabel} ስልኩን በOTP አረጋግጧል (${actorName})።`,
    };
  }

  if (action === 'DRIVER_VERIFIED') {
    return {
      summaryEn: `Driver ${driverLabel} verification status changed from Unverified to Verified by ${actorName}.`,
      summaryAm: `የሹፌር ${driverLabel} ማረጋገጫ ከያልተረጋገጠ ወደ የተረጋገጠ ተቀይሯል በ${actorName}።`,
    };
  }

  if (action === 'DRIVER_UNVERIFIED') {
    return {
      summaryEn: `Driver ${driverLabel} verification status changed from Verified to Unverified by ${actorName}.`,
      summaryAm: `የሹፌር ${driverLabel} ማረጋገጫ ከየተረጋገጠ ወደ ያልተረጋገጠ ተቀይሯል በ${actorName}።`,
    };
  }

  if (action === 'DRIVER_DEACTIVATED') {
    const reason =
      typeof next?.suspendedReason === 'string' && next.suspendedReason.trim()
        ? next.suspendedReason.trim()
        : details?.includes(':')
          ? details.slice(details.indexOf(':') + 1).trim()
          : null;
    return {
      summaryEn: `Driver ${driverLabel} suspended (Active to Suspended) by ${actorName}.${reason ? ` Reason: ${reason}.` : ''}`,
      summaryAm: `ሹፌር ${driverLabel} ታግዷል (ከንቁ ወደ የታገደ) በ${actorName}።${reason ? ` ምክንያት፡ ${reason}።` : ''}`,
    };
  }

  if (action === 'DRIVER_REACTIVATED') {
    const reason = details?.includes(':')
      ? details.slice(details.indexOf(':') + 1).trim()
      : null;
    return {
      summaryEn: `Driver ${driverLabel} reactivated (Suspended to Active) by ${actorName}.${reason ? ` Reason: ${reason}.` : ''}`,
      summaryAm: `የሹፌር ${driverLabel} እገዳ ተነስቷል (ከታገደ ወደ ንቁ) በ${actorName}።${reason ? ` ምክንያት፡ ${reason}።` : ''}`,
    };
  }

  if (action === 'DRIVER_PAYOUT_ACCOUNT_UPDATED') {
    const prevType =
      typeof prev?.payoutAccountType === 'string' && prev.payoutAccountType
        ? prev.payoutAccountType
        : null;
    const prevAcc =
      typeof prev?.payoutAccountNumber === 'string' && prev.payoutAccountNumber
        ? maskAccountNumber(prev.payoutAccountNumber)
        : null;
    const nextType =
      typeof next?.payoutAccountType === 'string' && next.payoutAccountType
        ? next.payoutAccountType
        : null;
    const nextAcc =
      typeof next?.payoutAccountNumber === 'string' && next.payoutAccountNumber
        ? maskAccountNumber(next.payoutAccountNumber)
        : null;

    const oldPayout =
      prevType || prevAcc
        ? `${prevType ?? ''} ${prevAcc ?? ''}`.trim()
        : NOT_RECORDED_EN;
    const newPayout =
      nextType || nextAcc
        ? `${nextType ?? ''} ${nextAcc ?? ''}`.trim()
        : details ?? NOT_RECORDED_EN;

    return {
      summaryEn: `Driver ${driverLabel} payout account changed from ${oldPayout} to ${newPayout} by ${actorName}.`,
      summaryAm: `የሹፌር ${driverLabel} የክፍያ መለያ ከ${oldPayout === NOT_RECORDED_EN ? NOT_RECORDED_AM : oldPayout} ወደ ${newPayout} ተቀይሯል በ${actorName}።`,
    };
  }

  if (changes.length > 0) {
    const partsEn = changes.map(
      (c) => `${c.labelEn} changed from ${c.oldValue} to ${c.newValue}`,
    );
    const partsAm = changes.map((c) => `${c.labelAm} ተቀይሯል`);
    return {
      summaryEn: `Driver ${driverLabel}: ${partsEn.join('; ')} by ${actorName}.`,
      summaryAm: `ሹፌር ${driverLabel}፡ ${partsAm.join('፣ ')} በ${actorName}።`,
    };
  }

  return {
    summaryEn: `Driver ${driverLabel} updated by ${actorName}.${details ? ` (${details})` : ''}`,
    summaryAm: `የሹፌር ${driverLabel} መረጃ ተሻሽሏል በ${actorName}።`,
  };
}

export async function getDriversHistory(
  query: DriversHistoryQuery,
): Promise<DriversHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
  const { byKey: staffByKey } = buildStaffLookupMaps(staffRows);

  const driverWhere: Prisma.DriverWhereInput = query.driverId
    ? { id: query.driverId }
    : {};

  const drivers = await prisma.driver.findMany({
    where: driverWhere,
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      driverCode: true,
      carModel: true,
      plateNumber: true,
      isVerified: true,
      isSuspended: true,
      suspendedAt: true,
      suspendedReason: true,
      payoutAccountType: true,
      payoutAccountNumber: true,
      payoutUpdatedAt: true,
      createdAt: true,
    },
  });

  const driverById = new Map(drivers.map((d) => [d.id, d]));
  const driverByKey = new Map<string, (typeof drivers)[number]>();
  for (const d of drivers) {
    driverByKey.set(d.id, d);
    driverByKey.set(d.driverCode, d);
    driverByKey.set(d.phone, d);
    driverByKey.set(maskPhone(d.phone), d);
  }

  const allDriverLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { targetType: 'DRIVER' },
        { action: { in: DRIVER_HISTORY_ACTIONS } },
      ],
      status: 'SUCCESS',
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const resolveActor = (actorType: string, actorId?: string | null) => {
    if (!actorId) {
      return {
        name: NOT_RECORDED_EN,
        role: null as AdminRole | null,
        staffId: null as string | null,
      };
    }
    if (actorType === 'ADMIN') {
      const staff = staffByKey.get(actorId) ?? staffByKey.get(actorId.toLowerCase());
      if (staff) {
        return { name: staff.fullName, role: staff.role, staffId: staff.id };
      }
      return { name: maskPhone(actorId), role: null as AdminRole | null, staffId: null as string | null };
    }
    const drv = driverByKey.get(actorId);
    if (drv) {
      return { name: `${drv.fullName} (Driver)`, role: null as AdminRole | null, staffId: null as string | null };
    }
    return { name: maskPhone(actorId), role: null as AdminRole | null, staffId: null as string | null };
  };

  const matchLogToDriver = (log: (typeof allDriverLogs)[number]) => {
    if (log.targetId && driverById.has(log.targetId)) {
      return driverById.get(log.targetId)!;
    }
    if (log.actorType === 'DRIVER' && log.actorId && driverByKey.has(log.actorId)) {
      return driverByKey.get(log.actorId)!;
    }
    if (log.details) {
      for (const d of drivers) {
        if (log.details.includes(d.driverCode)) {
          return d;
        }
      }
    }
    return null;
  };

  const dateWhere = buildDateWhere(query);
  const inDateRange = (dt: Date) => {
    if (!dateWhere) return true;
    const ms = dt.getTime();
    if (dateWhere.gte instanceof Date && ms < dateWhere.gte.getTime()) return false;
    if (dateWhere.lte instanceof Date && ms > dateWhere.lte.getTime()) return false;
    return true;
  };

  const recordedRegFor = new Set<string>();
  const recordedSuspFor = new Set<string>();
  const recordedPayoutFor = new Set<string>();
  const latestVerificationFor = new Map<
    string,
    { at: string; byName: string }
  >();

  type InternalDriverHistoryItem = ReadableHistoryItem & {
    _actorStaffId: string | null;
    _eventType: DriverHistoryEventFilter;
  };

  const rawItems: InternalDriverHistoryItem[] = [];
  const peopleMap = new Map<string, string>();

  for (const log of allDriverLogs) {
    const matchedDriver = matchLogToDriver(log);
    if (query.driverId && (!matchedDriver || matchedDriver.id !== query.driverId)) {
      continue;
    }

    const driverId = matchedDriver?.id ?? log.targetId ?? null;
    const driverName = matchedDriver?.fullName ?? NOT_RECORDED_EN;
    const driverCode = matchedDriver?.driverCode ?? '';
    const actor = resolveActor(log.actorType, log.actorId);

    const parsedPrev = parseJsonRecord(log.previousValues);
    const parsedNext = parseJsonRecord(log.newValues);

    if (driverId) {
      if (log.action === 'DRIVER_REGISTERED') recordedRegFor.add(driverId);
      if (log.action === 'DRIVER_DEACTIVATED') recordedSuspFor.add(driverId);
      if (log.action === 'DRIVER_PAYOUT_ACCOUNT_UPDATED') recordedPayoutFor.add(driverId);
      if (
        !latestVerificationFor.has(driverId) &&
        (log.action === 'DRIVER_VERIFIED' ||
          ((log.action === 'DRIVER_UPDATED' || log.action === 'DRIVER_PHONE_VERIFIED') &&
            (parsedNext?.isVerified === true || log.details?.includes('verified=true'))))
      ) {
        latestVerificationFor.set(driverId, {
          at: log.createdAt.toISOString(),
          byName: actor.name,
        });
      }
    }

    if (!inDateRange(log.createdAt)) continue;

    if (actor.staffId) {
      const roleLabel = actor.role ? ROLE_LABELS[actor.role].en : '';
      peopleMap.set(
        actor.staffId,
        roleLabel ? `${actor.name} (${roleLabel})` : actor.name,
      );
    }

    const changes = buildDriverChanges(parsedPrev, parsedNext);
    const eventType = classifyDriverEvent(log.action, changes);
    const { summaryEn, summaryAm } = buildDriverSentence({
      action: log.action,
      actorName: actor.name,
      driverName,
      driverCode,
      prev: parsedPrev,
      next: parsedNext,
      changes,
      details: log.details,
    });

    rawItems.push({
      id: log.id,
      area: 'DRIVERS',
      action: log.action,
      actorName: actor.name,
      actorRole: actor.role,
      targetId: driverId,
      targetName: driverCode ? `${driverName} (#${driverCode})` : driverName,
      summaryEn,
      summaryAm,
      changes,
      createdAt: log.createdAt.toISOString(),
      _actorStaffId: actor.staffId,
      _eventType: eventType,
    });
  }

  // Synthesize strictly factual DB-timestamped milestones when pre-audit rows exist
  for (const d of drivers) {
    if (!recordedRegFor.has(d.id) && inDateRange(d.createdAt)) {
      rawItems.push({
        id: `${d.id}-reg-fallback`,
        area: 'DRIVERS',
        action: 'DRIVER_REGISTERED',
        actorName: d.fullName,
        actorRole: null,
        targetId: d.id,
        targetName: `${d.fullName} (#${d.driverCode})`,
        summaryEn: `Driver ${d.fullName} (#${d.driverCode}, ${d.carModel}, Plate ${d.plateNumber}) registered on TarifPay.`,
        summaryAm: `ሹፌር ${d.fullName} (#${d.driverCode}፣ ${d.carModel}፣ ሰሌዳ ${d.plateNumber}) በTarifPay ተመዝግቧል።`,
        changes: [
          {
            field: 'driverCode',
            labelEn: 'Driver code',
            labelAm: 'የሹፌር ኮድ',
            oldValue: NOT_RECORDED_EN,
            newValue: d.driverCode,
          },
          {
            field: 'carModel',
            labelEn: 'Vehicle model',
            labelAm: 'የተሽከርካሪ ዓይነት',
            oldValue: NOT_RECORDED_EN,
            newValue: d.carModel,
          },
        ],
        createdAt: d.createdAt.toISOString(),
        _actorStaffId: null,
        _eventType: 'REGISTRATION',
      });
    }

    if (d.isSuspended && d.suspendedAt && !recordedSuspFor.has(d.id) && inDateRange(d.suspendedAt)) {
      rawItems.push({
        id: `${d.id}-susp-fallback`,
        area: 'DRIVERS',
        action: 'DRIVER_DEACTIVATED',
        actorName: NOT_RECORDED_EN,
        actorRole: null,
        targetId: d.id,
        targetName: `${d.fullName} (#${d.driverCode})`,
        summaryEn: `Driver ${d.fullName} (#${d.driverCode}) suspended (${NOT_RECORDED_EN} staff).${d.suspendedReason ? ` Reason: ${d.suspendedReason}.` : ''}`,
        summaryAm: `ሹፌር ${d.fullName} (#${d.driverCode}) ታግዷል (ያገደው ሰራተኛ፡ ${NOT_RECORDED_AM})።${d.suspendedReason ? ` ምክንያት፡ ${d.suspendedReason}።` : ''}`,
        changes: [
          {
            field: 'isSuspended',
            labelEn: 'Account suspension',
            labelAm: 'የመለያ እገዳ',
            oldValue: 'Active',
            newValue: 'Suspended',
          },
        ],
        createdAt: d.suspendedAt.toISOString(),
        _actorStaffId: null,
        _eventType: 'SUSPENSION',
      });
    }

    if (
      d.payoutAccountNumber &&
      d.payoutUpdatedAt &&
      !recordedPayoutFor.has(d.id) &&
      inDateRange(d.payoutUpdatedAt)
    ) {
      const maskedAcc = maskAccountNumber(d.payoutAccountNumber);
      const nextPayout = `${d.payoutAccountType ?? ''} ${maskedAcc}`.trim();
      rawItems.push({
        id: `${d.id}-payout-fallback`,
        area: 'DRIVERS',
        action: 'DRIVER_PAYOUT_ACCOUNT_UPDATED',
        actorName: d.fullName,
        actorRole: null,
        targetId: d.id,
        targetName: `${d.fullName} (#${d.driverCode})`,
        summaryEn: `Driver ${d.fullName} (#${d.driverCode}) payout account set to ${nextPayout} (prior account: ${NOT_RECORDED_EN}).`,
        summaryAm: `የሹፌር ${d.fullName} (#${d.driverCode}) የክፍያ መለያ ወደ ${nextPayout} ተቀይሯል (ቀዳሚው፡ ${NOT_RECORDED_AM})።`,
        changes: [
          {
            field: 'payoutAccountNumber',
            labelEn: 'Payout account',
            labelAm: 'የክፍያ መለያ ቁጥር',
            oldValue: NOT_RECORDED_EN,
            newValue: maskedAcc,
          },
        ],
        createdAt: d.payoutUpdatedAt.toISOString(),
        _actorStaffId: null,
        _eventType: 'PAYOUT',
      });
    }
  }

  rawItems.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  // Include Operations staff and matched drivers in person filter
  for (const s of staffRows) {
    if (s.role === AdminRole.OPERATIONS && !peopleMap.has(s.id)) {
      peopleMap.set(s.id, `${s.fullName} (${ROLE_LABELS[s.role].en})`);
    }
  }
  if (!query.driverId) {
    for (const d of drivers) {
      peopleMap.set(d.id, `${d.fullName} (#${d.driverCode})`);
    }
  }

  const eventFilter = (query.eventType ?? 'ALL').toUpperCase();
  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredItems = rawItems
    .filter((item) => {
      if (
        eventFilter === 'REGISTRATION' ||
        eventFilter === 'VERIFICATION' ||
        eventFilter === 'SUSPENSION' ||
        eventFilter === 'PAYOUT' ||
        eventFilter === 'PROFILE'
      ) {
        if (item._eventType !== eventFilter) return false;
      }
      if (personFilter && personFilter !== 'all') {
        const selectedStaff = staffRows.find((s) => s.id.toLowerCase() === personFilter);
        const matchStaffActor = item._actorStaffId?.toLowerCase() === personFilter;
        const matchTargetDriver = item.targetId?.toLowerCase() === personFilter;
        const matchName = selectedStaff
          ? item.actorName.toLowerCase() === selectedStaff.fullName.toLowerCase()
          : item.actorName.toLowerCase().includes(personFilter) ||
            item.targetName.toLowerCase().includes(personFilter);
        if (!matchStaffActor && !matchTargetDriver && !matchName) return false;
      }
      if (searchFilter) {
        const changesText = item.changes
          .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
          .join(' ');
        const hay =
          `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${item.targetName} ${changesText}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map(({ _actorStaffId: _a, _eventType: _e, ...rest }) => rest);

  const lifecycle: DriverLifecycleSummaryRecord[] = drivers
    .filter((d) => {
      if (searchFilter) {
        const hay =
          `${d.fullName} ${d.driverCode} ${d.carModel} ${d.plateNumber} ${maskPhone(d.phone)}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      if (personFilter && personFilter !== 'all' && driverById.has(query.person!.trim())) {
        if (d.id.toLowerCase() !== personFilter) return false;
      }
      return true;
    })
    .map((d) => {
      const ver = latestVerificationFor.get(d.id);
      return {
        driverId: d.id,
        fullName: d.fullName,
        driverCode: d.driverCode,
        maskedPhone: maskPhone(d.phone),
        carModel: d.carModel,
        plateNumber: d.plateNumber,
        registeredAt: d.createdAt.toISOString(),
        verifiedStatus: d.isSuspended
          ? 'SUSPENDED'
          : d.isVerified
            ? 'VERIFIED'
            : 'PENDING',
        verifiedAt: ver ? ver.at : null,
        verifiedByName: ver ? ver.byName : NOT_RECORDED_EN,
        maskedPayoutAccount: d.payoutAccountNumber
          ? maskAccountNumber(d.payoutAccountNumber)
          : null,
        payoutAccountType: d.payoutAccountType ?? null,
        payoutUpdatedAt: d.payoutUpdatedAt ? d.payoutUpdatedAt.toISOString() : null,
      };
    });

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    lifecycle,
    items: filteredItems.slice(offset, offset + pageSize),
    people: Array.from(peopleMap.entries()).map(([id, label]) => ({
      id,
      label,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}


const ROUTE_HISTORY_ACTIONS = [
  'ROUTE_CREATED',
  'ROUTE_UPDATED',
  'ROUTE_ACTIVATED',
  'ROUTE_SWAPPED',
  'ROUTE_DELETED',
];

const ROUTE_FIELD_LABELS: Record<string, { en: string; am: string }> = {
  fare: { en: 'Fare', am: 'ታሪፍ' },
  fromName: { en: 'Starting point', am: 'መነሻ' },
  toName: { en: 'Destination point', am: 'መዳረሻ' },
  stopsCount: { en: 'Mid-route stops', am: 'መካከለኛ ፌርማታዎች' },
  activeRouteId: { en: 'Active route', am: 'ንቁ መስመር' },
};

function formatRouteFieldValue(
  field: string,
  val: unknown,
  lang: 'en' | 'am',
): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  if (field === 'fare') {
    const n = Number(val);
    if (!Number.isFinite(n)) {
      return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
    }
    return `${n.toFixed(2)} ${lang === 'am' ? 'ብር' : 'Birr'}`;
  }
  return String(val);
}

function buildRouteChanges(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): HistoryChangeDiff[] {
  const tracked = ['fare', 'fromName', 'toName', 'stopsCount', 'activeRouteId'] as const;
  const out: HistoryChangeDiff[] = [];

  for (const field of tracked) {
    const hasPrev = prev !== null && field in prev;
    const hasNext = next !== null && field in next;
    if (!hasPrev && !hasNext) continue;

    const oldRaw = hasPrev ? prev![field] : null;
    const newRaw = hasNext ? next![field] : null;
    if (JSON.stringify(oldRaw) === JSON.stringify(newRaw)) continue;

    const meta = ROUTE_FIELD_LABELS[field];
    out.push({
      field,
      labelEn: meta.en,
      labelAm: meta.am,
      oldValue: formatRouteFieldValue(field, oldRaw, 'en'),
      newValue: formatRouteFieldValue(field, newRaw, 'en'),
    });
  }

  return out;
}

function classifyRouteEvent(
  action: string,
  changes: HistoryChangeDiff[],
): RouteHistoryEventFilter {
  if (action === 'ROUTE_CREATED') return 'CREATED';
  if (action === 'ROUTE_SWAPPED') return 'SWAPPED';
  if (action === 'ROUTE_ACTIVATED') return 'ACTIVATED';
  if (action === 'ROUTE_DELETED') return 'DELETED';
  if (changes.some((c) => c.field === 'fare')) return 'FARE';
  return 'FARE';
}

function buildRouteSentence(params: {
  action: string;
  actorName: string;
  driverCode: string;
  routeLabel: string;
  prev: Record<string, unknown> | null;
  next: Record<string, unknown> | null;
  changes: HistoryChangeDiff[];
}): { summaryEn: string; summaryAm: string } {
  const { action, actorName, driverCode, routeLabel, prev, next, changes } = params;
  const prefix = driverCode ? `Route ${routeLabel} (#${driverCode})` : `Route ${routeLabel}`;
  const prefixAm = driverCode ? `መስመር ${routeLabel} (#${driverCode})` : `መስመር ${routeLabel}`;

  if (action === 'ROUTE_CREATED') {
    const fareEn = formatRouteFieldValue('fare', next?.fare, 'en');
    const fareAm = formatRouteFieldValue('fare', next?.fare, 'am');
    return {
      summaryEn: `${prefix} created with fare ${fareEn} by ${actorName}.`,
      summaryAm: `${prefixAm} በ${fareAm} ታሪፍ ተፈጥሯል በ${actorName}።`,
    };
  }

  if (action === 'ROUTE_SWAPPED') {
    const oldDir =
      prev?.fromName && prev?.toName
        ? `${prev.fromName} -> ${prev.toName}`
        : NOT_RECORDED_EN;
    const newDir =
      next?.fromName && next?.toName
        ? `${next.fromName} -> ${next.toName}`
        : routeLabel;
    return {
      summaryEn: `${prefix} direction swapped from ${oldDir} to ${newDir} by ${actorName}.`,
      summaryAm: `${prefixAm} አቅጣጫ ከ${oldDir === NOT_RECORDED_EN ? NOT_RECORDED_AM : oldDir} ወደ ${newDir} ተቀይሯል በ${actorName}።`,
    };
  }

  if (action === 'ROUTE_ACTIVATED') {
    return {
      summaryEn: `${prefix} set as active trip route by ${actorName}.`,
      summaryAm: `${prefixAm} ንቁ መስመር ሆኖ ተመርጧል በ${actorName}።`,
    };
  }

  if (action === 'ROUTE_DELETED') {
    const fareEn = formatRouteFieldValue('fare', prev?.fare, 'en');
    const fareAm = formatRouteFieldValue('fare', prev?.fare, 'am');
    return {
      summaryEn: `${prefix} (fare ${fareEn}) removed by ${actorName}.`,
      summaryAm: `${prefixAm} (ታሪፍ ${fareAm}) ተሰርዟል በ${actorName}።`,
    };
  }

  if (changes.length > 0) {
    const partsEn = changes.map(
      (c) => `${c.labelEn} changed from ${c.oldValue} to ${c.newValue}`,
    );
    const partsAm = changes.map((c) => {
      const valOld = formatRouteFieldValue(c.field, prev?.[c.field], 'am');
      const valNew = formatRouteFieldValue(c.field, next?.[c.field], 'am');
      return `${c.labelAm} ከ${valOld} ወደ ${valNew} ተቀይሯል`;
    });
    return {
      summaryEn: `${prefix}: ${partsEn.join('; ')} by ${actorName}.`,
      summaryAm: `${prefixAm}፡ ${partsAm.join('፣ ')} በ${actorName}።`,
    };
  }

  return {
    summaryEn: `${prefix} updated by ${actorName}.`,
    summaryAm: `${prefixAm} ተሻሽሏል በ${actorName}።`,
  };
}

export async function getRoutesHistory(
  query: RoutesHistoryQuery,
): Promise<RoutesHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
  const { byKey: staffByKey } = buildStaffLookupMaps(staffRows);

  const driverWhere: Prisma.DriverWhereInput = query.driverId
    ? { id: query.driverId }
    : {};
  const drivers = await prisma.driver.findMany({
    where: driverWhere,
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      driverCode: true,
      plateNumber: true,
      activeRouteId: true,
    },
  });

  const driverById = new Map(drivers.map((d) => [d.id, d]));
  const driverByKey = new Map<string, (typeof drivers)[number]>();
  for (const d of drivers) {
    driverByKey.set(d.id, d);
    driverByKey.set(d.driverCode, d);
    driverByKey.set(d.phone, d);
    driverByKey.set(maskPhone(d.phone), d);
  }

  const routeWhere: Prisma.RouteWhereInput = {};
  if (query.driverId) routeWhere.driverId = query.driverId;
  if (query.routeId) routeWhere.id = query.routeId;

  const routes = await prisma.route.findMany({
    where: routeWhere,
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      driverId: true,
      fromName: true,
      toName: true,
      fare: true,
      createdAt: true,
    },
  });
  const routeById = new Map(routes.map((r) => [r.id, r]));

  const allRouteLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { targetType: 'ROUTE' },
        { action: { in: ROUTE_HISTORY_ACTIONS } },
      ],
      status: 'SUCCESS',
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const resolveRouteActor = (actorType: string, actorId?: string | null) => {
    if (!actorId) {
      return { name: NOT_RECORDED_EN, role: null as AdminRole | null };
    }
    if (actorType === 'ADMIN') {
      const staff = staffByKey.get(actorId) ?? staffByKey.get(actorId.toLowerCase());
      if (staff) return { name: staff.fullName, role: staff.role };
      return { name: maskPhone(actorId), role: null as AdminRole | null };
    }
    const drv = driverByKey.get(actorId);
    if (drv) return { name: `${drv.fullName} (Driver)`, role: null as AdminRole | null };
    return { name: maskPhone(actorId), role: null as AdminRole | null };
  };

  const dateWhere = buildDateWhere(query);
  const inDateRange = (dt: Date) => {
    if (!dateWhere) return true;
    const ms = dt.getTime();
    if (dateWhere.gte instanceof Date && ms < dateWhere.gte.getTime()) return false;
    if (dateWhere.lte instanceof Date && ms > dateWhere.lte.getTime()) return false;
    return true;
  };

  const recordedCreateForRoute = new Set<string>();
  const latestFareChangeForRoute = new Map<
    string,
    { previousFare: string; changedAt: string }
  >();

  type InternalRouteHistoryItem = ReadableHistoryItem & {
    _driverId: string | null;
    _eventType: RouteHistoryEventFilter;
  };

  const rawItems: InternalRouteHistoryItem[] = [];
  const peopleMap = new Map<string, string>();

  for (const log of allRouteLogs) {
    const parsedPrev = parseJsonRecord(log.previousValues);
    const parsedNext = parseJsonRecord(log.newValues);
    const matchedRoute = log.targetId ? routeById.get(log.targetId) : undefined;

    const inferredDriverId =
      matchedRoute?.driverId ??
      (typeof parsedNext?.driverId === 'string' ? parsedNext.driverId : undefined) ??
      (typeof parsedPrev?.driverId === 'string' ? parsedPrev.driverId : undefined) ??
      (log.actorType === 'DRIVER' && log.actorId
        ? driverByKey.get(log.actorId)?.id
        : undefined) ??
      null;

    if (query.driverId && inferredDriverId !== query.driverId) {
      continue;
    }
    if (query.routeId && log.targetId !== query.routeId) {
      continue;
    }

    const matchedDriver = inferredDriverId ? driverById.get(inferredDriverId) : undefined;
    const actor = resolveRouteActor(log.actorType, log.actorId);

    if (log.targetId && log.action === 'ROUTE_CREATED') {
      recordedCreateForRoute.add(log.targetId);
    }
    if (
      log.targetId &&
      parsedPrev &&
      'fare' in parsedPrev &&
      !latestFareChangeForRoute.has(log.targetId)
    ) {
      latestFareChangeForRoute.set(log.targetId, {
        previousFare: formatRouteFieldValue('fare', parsedPrev.fare, 'en'),
        changedAt: log.createdAt.toISOString(),
      });
    }

    if (!inDateRange(log.createdAt)) continue;

    if (matchedDriver) {
      peopleMap.set(
        matchedDriver.id,
        `${matchedDriver.fullName} (#${matchedDriver.driverCode})`,
      );
    }

    const fromVal =
      (typeof parsedNext?.fromName === 'string' && parsedNext.fromName) ||
      matchedRoute?.fromName ||
      (typeof parsedPrev?.fromName === 'string' && parsedPrev.fromName) ||
      '';
    const toVal =
      (typeof parsedNext?.toName === 'string' && parsedNext.toName) ||
      matchedRoute?.toName ||
      (typeof parsedPrev?.toName === 'string' && parsedPrev.toName) ||
      '';
    const routeLabel =
      fromVal && toVal ? `${fromVal} -> ${toVal}` : NOT_RECORDED_EN;

    const changes = buildRouteChanges(parsedPrev, parsedNext);
    const eventType = classifyRouteEvent(log.action, changes);
    const { summaryEn, summaryAm } = buildRouteSentence({
      action: log.action,
      actorName: actor.name,
      driverCode: matchedDriver?.driverCode ?? '',
      routeLabel,
      prev: parsedPrev,
      next: parsedNext,
      changes,
    });

    rawItems.push({
      id: log.id,
      area: 'ROUTES',
      action: log.action,
      actorName: actor.name,
      actorRole: actor.role,
      targetId: log.targetId ?? null,
      targetName: matchedDriver
        ? `${routeLabel} (#${matchedDriver.driverCode})`
        : routeLabel,
      summaryEn,
      summaryAm,
      changes,
      createdAt: log.createdAt.toISOString(),
      _driverId: matchedDriver?.id ?? inferredDriverId,
      _eventType: eventType,
    });
  }

  // Fallback for pre-audit routes (uses route.createdAt accurately)
  for (const r of routes) {
    if (!recordedCreateForRoute.has(r.id) && inDateRange(r.createdAt)) {
      const drv = driverById.get(r.driverId);
      const actorName = drv ? `${drv.fullName} (Driver)` : NOT_RECORDED_EN;
      const fareNum = Number(r.fare);
      const fareEn = `${Number.isFinite(fareNum) ? fareNum.toFixed(2) : r.fare} Birr`;
      const fareAm = `${Number.isFinite(fareNum) ? fareNum.toFixed(2) : r.fare} ብር`;
      const code = drv?.driverCode ?? '';
      const routeLabel = `${r.fromName} -> ${r.toName}`;

      if (drv) {
        peopleMap.set(drv.id, `${drv.fullName} (#${drv.driverCode})`);
      }

      rawItems.push({
        id: `${r.id}-created-fallback`,
        area: 'ROUTES',
        action: 'ROUTE_CREATED',
        actorName,
        actorRole: null,
        targetId: r.id,
        targetName: code ? `${routeLabel} (#${code})` : routeLabel,
        summaryEn: `Route ${routeLabel}${code ? ` (#${code})` : ''} created with initial fare ${fareEn}.`,
        summaryAm: `መስመር ${routeLabel}${code ? ` (#${code})` : ''} በ${fareAm} መነሻ ታሪፍ ተፈጥሯል።`,
        changes: [
          {
            field: 'fare',
            labelEn: 'Fare',
            labelAm: 'ታሪፍ',
            oldValue: NOT_RECORDED_EN,
            newValue: fareEn,
          },
        ],
        createdAt: r.createdAt.toISOString(),
        _driverId: r.driverId,
        _eventType: 'CREATED',
      });
    }
  }

  rawItems.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  if (!query.driverId) {
    for (const d of drivers) {
      if (!peopleMap.has(d.id)) {
        peopleMap.set(d.id, `${d.fullName} (#${d.driverCode})`);
      }
    }
  }

  const eventFilter = (query.eventType ?? 'ALL').toUpperCase();
  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredItems = rawItems
    .filter((item) => {
      if (
        eventFilter === 'FARE' ||
        eventFilter === 'CREATED' ||
        eventFilter === 'SWAPPED' ||
        eventFilter === 'ACTIVATED' ||
        eventFilter === 'DELETED'
      ) {
        if (item._eventType !== eventFilter) return false;
      }
      if (personFilter && personFilter !== 'all') {
        const drvMatch = item._driverId?.toLowerCase() === personFilter;
        const selectedDrv = driverById.get(query.person!.trim());
        const nameMatch = selectedDrv
          ? item.actorName.toLowerCase().includes(selectedDrv.fullName.toLowerCase()) ||
            item.targetName.includes(selectedDrv.driverCode)
          : item.actorName.toLowerCase().includes(personFilter);
        if (!drvMatch && !nameMatch) return false;
      }
      if (searchFilter) {
        const changesText = item.changes
          .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
          .join(' ');
        const hay =
          `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${item.targetName} ${changesText}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map(({ _driverId: _d, _eventType: _e, ...rest }) => rest);

  const routeSummaries: RouteFareSummaryRecord[] = routes
    .filter((r) => {
      const drv = driverById.get(r.driverId);
      if (personFilter && personFilter !== 'all') {
        if (r.driverId.toLowerCase() !== personFilter) return false;
      }
      if (searchFilter) {
        const hay =
          `${r.fromName} ${r.toName} ${Number(r.fare).toFixed(2)} ${drv?.fullName ?? ''} ${drv?.driverCode ?? ''} ${drv?.plateNumber ?? ''}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map((r) => {
      const drv = driverById.get(r.driverId);
      const fareInfo = latestFareChangeForRoute.get(r.id);
      const fareNum = Number(r.fare);
      return {
        routeId: r.id,
        driverId: r.driverId,
        driverName: drv?.fullName ?? NOT_RECORDED_EN,
        driverCode: drv?.driverCode ?? '',
        plateNumber: drv?.plateNumber ?? '',
        fromName: r.fromName,
        toName: r.toName,
        currentFare: `${Number.isFinite(fareNum) ? fareNum.toFixed(2) : r.fare} Birr`,
        previousFare: fareInfo?.previousFare ?? NOT_RECORDED_EN,
        isActive: drv?.activeRouteId === r.id,
        createdAt: r.createdAt.toISOString(),
        lastFareChangedAt: fareInfo?.changedAt ?? null,
      };
    });

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    routes: routeSummaries,
    items: filteredItems.slice(offset, offset + pageSize),
    people: Array.from(peopleMap.entries()).map(([id, label]) => ({
      id,
      label,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}


const CAMPAIGN_LIFECYCLE_AUDIT_ACTIONS = [
  'CAMPAIGN_CREATED',
  'CAMPAIGN_DRAFT_UPDATED',
  'EXCEPTIONAL_CAMPAIGN_DATES_MODIFIED',
  'CAMPAIGN_SUBMITTED_FOR_APPROVAL',
  'CAMPAIGN_APPROVED',
  'CAMPAIGN_ACTIVATED',
  'CAMPAIGN_CLOSED',
  'CAMPAIGN_COMPLETED',
  'CAMPAIGN_CANCELLED',
  'CAMPAIGN_RECONCILED',
  'DRAW_POOL_FROZEN',
  'DRAW_EXECUTED',
  'DRAW_SUPERSEDED_FOR_REPEAT',
  'WINNER_VERIFICATION_UPDATED',
  'PRIZE_HANDOVER_UPDATED',
];

const CAMPAIGN_STATUS_LABELS: Record<string, { en: string; am: string }> = {
  DRAFT: { en: 'Draft', am: 'ረቂቅ' },
  PENDING_APPROVAL: { en: 'Pending Approval', am: 'ማጽደቅ በመጠባበቅ ላይ' },
  SCHEDULED: { en: 'Scheduled', am: 'የታቀደ' },
  ACTIVE: { en: 'Active', am: 'ንቁ' },
  CLOSED: { en: 'Closed', am: 'የተዘጋ' },
  DRAW_COMPLETED: { en: 'Draw Completed', am: 'ዕጣ የወጣ' },
  COMPLETED: { en: 'Completed', am: 'የተጠናቀቀ' },
  CANCELLED: { en: 'Cancelled', am: 'የተሰረዘ' },
};

const WINNER_VERIF_LABELS: Record<string, { en: string; am: string }> = {
  PENDING_VERIFICATION: { en: 'Pending Verification', am: 'ማረጋገጫ በመጠባበቅ' },
  PENDING: { en: 'Pending Verification', am: 'ማረጋገጫ በመጠባበቅ' },
  VERIFIED: { en: 'Verified', am: 'የተረጋገጠ' },
  REJECTED: { en: 'Rejected', am: 'ውድቅ የተደረገ' },
  DISQUALIFIED: { en: 'Disqualified', am: 'ከውድድር የወጣ' },
};

const AWARD_STATUS_LABELS: Record<string, { en: string; am: string }> = {
  PENDING: { en: 'Pending Handover', am: 'ሽልማት በመጠባበቅ' },
  SCHEDULED: { en: 'Handover Scheduled', am: 'ሽልማት ተቀጥሯል' },
  HANDED_OVER: { en: 'Handed Over', am: 'ሽልማት ተሰጥቷል' },
  AWARDED: { en: 'Handed Over', am: 'ሽልማት ተሰጥቷል' },
  CANCELLED: { en: 'Cancelled', am: 'የተሰረዘ' },
  FORFEITED: { en: 'Forfeited', am: 'የቀረ' },
};

function formatCampaignVal(key: string, val: unknown, lang: 'en' | 'am'): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  const s = String(val);
  if (key === 'status' && CAMPAIGN_STATUS_LABELS[s]) {
    return CAMPAIGN_STATUS_LABELS[s][lang];
  }
  if (key === 'verificationStatus' && WINNER_VERIF_LABELS[s]) {
    return WINNER_VERIF_LABELS[s][lang];
  }
  if (key === 'awardStatus' && AWARD_STATUS_LABELS[s]) {
    return AWARD_STATUS_LABELS[s][lang];
  }
  if (key === 'participantType') {
    if (s === 'PASSENGER') return lang === 'am' ? 'ተሳፋሪ' : 'Passenger';
    if (s === 'DRIVER') return lang === 'am' ? 'ሹፌር' : 'Driver';
  }
  return Array.isArray(val) ? JSON.stringify(val) : s;
}

const CAMPAIGN_DIFF_LABELS: Record<string, { en: string; am: string }> = {
  status: { en: 'Campaign status', am: 'የዘመቻ ሁኔታ' },
  name: { en: 'Campaign name', am: 'የዘመቻ ስም' },
  startDate: { en: 'Start date', am: 'የመጀመሪያ ቀን' },
  endDate: { en: 'End date', am: 'የመጨረሻ ቀን' },
  approvalReference: { en: 'Approval reference', am: 'የማረጋገጫ ቁጥር' },
  approvingAuthority: { en: 'Approving authority', am: 'አጽዳቂ አካል' },
  participantType: { en: 'Pool type', am: 'የተሳታፊ ዓይነት' },
  eligibleEntryCount: { en: 'Eligible entries', am: 'ብቁ ዕጣዎች' },
  reserveCount: { en: 'Reserve winners', am: 'ተጠባባቂ አሸናፊዎች' },
  verificationStatus: { en: 'Winner verification', am: 'የአሸናፊ ማረጋገጫ' },
  awardStatus: { en: 'Prize handover', am: 'የሽልማት አሰጣጥ' },
  publicEntryNumber: { en: 'Entry ticket', am: 'የዕጣ ቁጥር' },
};

function buildCampaignChanges(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): HistoryChangeDiff[] {
  const keys = Array.from(
    new Set([...Object.keys(prev ?? {}), ...Object.keys(next ?? {})]),
  );
  const out: HistoryChangeDiff[] = [];

  for (const key of keys) {
    const meta = CAMPAIGN_DIFF_LABELS[key];
    if (!meta) continue;
    const oldRaw = prev && key in prev ? prev[key] : null;
    const newRaw = next && key in next ? next[key] : null;
    if (JSON.stringify(oldRaw) === JSON.stringify(newRaw)) continue;

    out.push({
      field: key,
      labelEn: meta.en,
      labelAm: meta.am,
      oldValue: formatCampaignVal(key, oldRaw, 'en'),
      newValue: formatCampaignVal(key, newRaw, 'en'),
    });
  }

  return out;
}

function classifyCampaignEvent(action: string): CampaignHistoryEventFilter {
  if (action === 'CAMPAIGN_CREATED' || action === 'CAMPAIGN_DRAFT_UPDATED') {
    return 'CREATION';
  }
  if (
    action === 'CAMPAIGN_SUBMITTED_FOR_APPROVAL' ||
    action === 'CAMPAIGN_APPROVED'
  ) {
    return 'APPROVAL';
  }
  if (
    action === 'DRAW_POOL_FROZEN' ||
    action === 'DRAW_EXECUTED' ||
    action === 'DRAW_SUPERSEDED_FOR_REPEAT'
  ) {
    return 'DRAW';
  }
  if (
    action === 'WINNER_VERIFICATION_UPDATED' ||
    action === 'PRIZE_HANDOVER_UPDATED'
  ) {
    return 'WINNER';
  }
  return 'LIFECYCLE';
}

function buildCampaignSentence(params: {
  action: string;
  actorName: string;
  campaignLabel: string;
  prev: Record<string, unknown> | null;
  next: Record<string, unknown> | null;
  reason?: string | null;
}): { summaryEn: string; summaryAm: string } {
  const { action, actorName, campaignLabel, prev, next, reason } = params;
  const reasonEn = reason ? ` Reason: ${reason}.` : '';
  const reasonAm = reason ? ` ምክንያት፡ ${reason}።` : '';

  if (action === 'CAMPAIGN_CREATED') {
    return {
      summaryEn: `Campaign ${campaignLabel} created (Draft) by ${actorName}.`,
      summaryAm: `ዘመቻ ${campaignLabel} ተፈጥሯል (ረቂቅ) በ${actorName}።`,
    };
  }
  if (action === 'CAMPAIGN_DRAFT_UPDATED') {
    return {
      summaryEn: `Campaign ${campaignLabel} draft settings updated by ${actorName}.`,
      summaryAm: `የዘመቻ ${campaignLabel} ረቂቅ ቅንብር ተሻሽሏል በ${actorName}።`,
    };
  }
  if (action === 'EXCEPTIONAL_CAMPAIGN_DATES_MODIFIED') {
    return {
      summaryEn: `Campaign ${campaignLabel} dates modified by ${actorName}.${reasonEn}`,
      summaryAm: `የዘመቻ ${campaignLabel} ቀናት ተቀይረዋል በ${actorName}።${reasonAm}`,
    };
  }
  if (action === 'CAMPAIGN_SUBMITTED_FOR_APPROVAL') {
    return {
      summaryEn: `Campaign ${campaignLabel} status changed from Draft to Pending Approval by ${actorName}.`,
      summaryAm: `ዘመቻ ${campaignLabel} ከረቂቅ ወደ ማጽደቅ በመጠባበቅ ላይ ተቀይሯል በ${actorName}።`,
    };
  }
  if (action === 'CAMPAIGN_APPROVED') {
    const oldSt = formatCampaignVal('status', prev?.status ?? 'PENDING_APPROVAL', 'en');
    const newSt = formatCampaignVal('status', next?.status ?? 'SCHEDULED', 'en');
    const oldAm = formatCampaignVal('status', prev?.status ?? 'PENDING_APPROVAL', 'am');
    const newAm = formatCampaignVal('status', next?.status ?? 'SCHEDULED', 'am');
    const ref =
      typeof next?.approvalReference === 'string' && next.approvalReference
        ? ` (Ref: ${next.approvalReference}${next.approvingAuthority ? ` · ${next.approvingAuthority}` : ''})`
        : '';
    return {
      summaryEn: `Campaign ${campaignLabel} approved (${oldSt} -> ${newSt}) by ${actorName}${ref}.`,
      summaryAm: `ዘመቻ ${campaignLabel} ጸድቋል (${oldAm} → ${newAm}) በ${actorName}${ref}።`,
    };
  }
  if (
    action === 'CAMPAIGN_ACTIVATED' ||
    action === 'CAMPAIGN_CLOSED' ||
    action === 'CAMPAIGN_COMPLETED' ||
    action === 'CAMPAIGN_CANCELLED'
  ) {
    const oldEn = formatCampaignVal('status', prev?.status, 'en');
    const newEn = formatCampaignVal('status', next?.status, 'en');
    const oldAm = formatCampaignVal('status', prev?.status, 'am');
    const newAm = formatCampaignVal('status', next?.status, 'am');
    return {
      summaryEn: `Campaign ${campaignLabel} status changed from ${oldEn} to ${newEn} by ${actorName}.${reasonEn}`,
      summaryAm: `የዘመቻ ${campaignLabel} ሁኔታ ከ${oldAm} ወደ ${newAm} ተቀይሯል በ${actorName}።${reasonAm}`,
    };
  }
  if (action === 'CAMPAIGN_RECONCILED') {
    const countVal = next?.reconciledCancelledEntries ?? 0;
    return {
      summaryEn: `Campaign ${campaignLabel} reconciled (${countVal} reversed entry invalidations) by ${actorName}.`,
      summaryAm: `የዘመቻ ${campaignLabel} ሂሳብ ተመዛዝኗል (${countVal} የተሰረዙ ትኬቶች) በ${actorName}።`,
    };
  }
  if (action === 'DRAW_POOL_FROZEN') {
    const pEn = formatCampaignVal('participantType', next?.participantType, 'en');
    const pAm = formatCampaignVal('participantType', next?.participantType, 'am');
    const count = next?.eligibleEntryCount ?? NOT_RECORDED_EN;
    const reserve = next?.reserveCount ?? 0;
    return {
      summaryEn: `Draw pool frozen for ${campaignLabel} (${pEn}, ${count} eligible entries, ${reserve} reserve) by ${actorName}.`,
      summaryAm: `የ${campaignLabel} ዕጣ ዝርዝር ታግዷል (${pAm}፣ ${count} ብቁ ዕጣዎች) በ${actorName}።`,
    };
  }
  if (action === 'DRAW_EXECUTED') {
    const pEn = formatCampaignVal('participantType', next?.participantType, 'en');
    const pAm = formatCampaignVal('participantType', next?.participantType, 'am');
    const count = next?.eligibleEntryCount ?? NOT_RECORDED_EN;
    const selected = Array.isArray(next?.selectedEntries)
      ? (next!.selectedEntries as Array<Record<string, unknown>>)
          .map((w) => String(w.publicEntryNumber ?? ''))
          .filter(Boolean)
      : [];
    const winnersText = selected.length > 0 ? `: ${selected.join(', ')}` : '';
    return {
      summaryEn: `Draw executed for ${campaignLabel} (${pEn}, from ${count} eligible entries${winnersText}) by ${actorName}.`,
      summaryAm: `የ${campaignLabel} ዕጣ ወጥቷል (${pAm}፣ ከ${count} ብቁ ዕጣዎች${winnersText}) በ${actorName}።`,
    };
  }
  if (action === 'DRAW_SUPERSEDED_FOR_REPEAT') {
    return {
      summaryEn: `Draw superseded for repeat on ${campaignLabel} by ${actorName}.${reasonEn}`,
      summaryAm: `የ${campaignLabel} ዕጣ ለድጋሚ ውድድር ተተክቷል በ${actorName}።${reasonAm}`,
    };
  }
  if (action === 'WINNER_VERIFICATION_UPDATED') {
    const ticket =
      typeof next?.publicEntryNumber === 'string' && next.publicEntryNumber
        ? next.publicEntryNumber
        : NOT_RECORDED_EN;
    const oldEn = formatCampaignVal('verificationStatus', prev?.verificationStatus, 'en');
    const newEn = formatCampaignVal('verificationStatus', next?.verificationStatus, 'en');
    const oldAm = formatCampaignVal('verificationStatus', prev?.verificationStatus, 'am');
    const newAm = formatCampaignVal('verificationStatus', next?.verificationStatus, 'am');
    return {
      summaryEn: `Winner verification for ticket ${ticket} (${campaignLabel}) changed from ${oldEn} to ${newEn} by ${actorName}.${reasonEn}`,
      summaryAm: `የትኬት ${ticket} (${campaignLabel}) አሸናፊ ማረጋገጫ ከ${oldAm} ወደ ${newAm} ተቀይሯል በ${actorName}።${reasonAm}`,
    };
  }
  if (action === 'PRIZE_HANDOVER_UPDATED') {
    const ticket =
      typeof next?.publicEntryNumber === 'string' && next.publicEntryNumber
        ? next.publicEntryNumber
        : NOT_RECORDED_EN;
    const oldEn = formatCampaignVal('awardStatus', prev?.awardStatus, 'en');
    const newEn = formatCampaignVal('awardStatus', next?.awardStatus, 'en');
    const oldAm = formatCampaignVal('awardStatus', prev?.awardStatus, 'am');
    const newAm = formatCampaignVal('awardStatus', next?.awardStatus, 'am');
    return {
      summaryEn: `Prize handover for ticket ${ticket} (${campaignLabel}) changed from ${oldEn} to ${newEn} by ${actorName}.${reasonEn}`,
      summaryAm: `የትኬት ${ticket} (${campaignLabel}) ሽልማት አሰጣጥ ከ${oldAm} ወደ ${newAm} ተቀይሯል በ${actorName}።${reasonAm}`,
    };
  }

  return {
    summaryEn: `${action} on ${campaignLabel} by ${actorName}.${reasonEn}`,
    summaryAm: `በ${campaignLabel} ላይ ${action} ተከናውኗል በ${actorName}።${reasonAm}`,
  };
}

export async function getCampaignsHistory(
  query: CampaignsHistoryQuery,
): Promise<CampaignsHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
  const { byKey: staffByKey } = buildStaffLookupMaps(staffRows);

  const campaignWhere: Prisma.CampaignWhereInput = query.campaignId
    ? { id: query.campaignId }
    : {};

  const campaigns = await prisma.campaign.findMany({
    where: campaignWhere,
    orderBy: [{ createdAt: 'desc' }],
    include: {
      draws: {
        select: { id: true, drawStatus: true },
      },
      winners: {
        select: { id: true, verificationStatus: true, awardStatus: true },
      },
    },
  });
  const campaignById = new Map(campaigns.map((c) => [c.id, c]));

  const resolveStaff = (identifier?: string | null) => {
    if (!identifier || !identifier.trim()) {
      return {
        name: NOT_RECORDED_EN,
        role: null as AdminRole | null,
        staffId: null as string | null,
      };
    }
    const found =
      staffByKey.get(identifier) ?? staffByKey.get(identifier.toLowerCase());
    if (found) {
      return { name: found.fullName, role: found.role, staffId: found.id };
    }
    const masked = /^\+?\d{8,15}$/.test(identifier.trim())
      ? maskPhone(identifier)
      : identifier;
    return { name: masked, role: null as AdminRole | null, staffId: null as string | null };
  };

  const logWhere: Prisma.CampaignAuditLogWhereInput = {
    action: { in: CAMPAIGN_LIFECYCLE_AUDIT_ACTIONS },
  };
  if (query.campaignId) {
    logWhere.campaignId = query.campaignId;
  }

  const allLogs = await prisma.campaignAuditLog.findMany({
    where: logWhere,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const dateWhere = buildDateWhere(query);
  const inDateRange = (dt: Date) => {
    if (!dateWhere) return true;
    const ms = dt.getTime();
    if (dateWhere.gte instanceof Date && ms < dateWhere.gte.getTime()) return false;
    if (dateWhere.lte instanceof Date && ms > dateWhere.lte.getTime()) return false;
    return true;
  };

  const recordedCreate = new Set<string>();
  const recordedApprove = new Set<string>();

  type InternalCampaignItem = ReadableHistoryItem & {
    _actorStaffId: string | null;
    _eventType: CampaignHistoryEventFilter;
  };

  const rawItems: InternalCampaignItem[] = [];
  const peopleMap = new Map<string, string>();

  for (const log of allLogs) {
    const camp = log.campaignId ? campaignById.get(log.campaignId) : undefined;
    if (query.campaignId && log.campaignId !== query.campaignId) continue;

    if (log.campaignId && log.action === 'CAMPAIGN_CREATED') {
      recordedCreate.add(log.campaignId);
    }
    if (log.campaignId && log.action === 'CAMPAIGN_APPROVED') {
      recordedApprove.add(log.campaignId);
    }

    if (!inDateRange(log.createdAt)) continue;

    const actor = resolveStaff(log.adminEmail);
    if (actor.staffId) {
      const roleLabel = actor.role ? ROLE_LABELS[actor.role].en : '';
      peopleMap.set(
        actor.staffId,
        roleLabel ? `${actor.name} (${roleLabel})` : actor.name,
      );
    }

    const parsedPrev = parseJsonRecord(log.previousValue);
    const parsedNext = parseJsonRecord(log.newValue);
    const campLabel = camp
      ? `${camp.name} (${camp.code})`
      : typeof parsedNext?.name === 'string' && typeof parsedNext?.code === 'string'
        ? `${parsedNext.name} (${parsedNext.code})`
        : NOT_RECORDED_EN;

    const changes = buildCampaignChanges(parsedPrev, parsedNext);
    const { summaryEn, summaryAm } = buildCampaignSentence({
      action: log.action,
      actorName: actor.name,
      campaignLabel: campLabel,
      prev: parsedPrev,
      next: parsedNext,
      reason: log.reason,
    });

    rawItems.push({
      id: log.id,
      area: 'CAMPAIGNS',
      action: log.action,
      actorName: actor.name,
      actorRole: actor.role,
      targetId: log.campaignId ?? log.entityId ?? null,
      targetName: campLabel,
      summaryEn,
      summaryAm,
      changes,
      createdAt: log.createdAt.toISOString(),
      _actorStaffId: actor.staffId,
      _eventType: classifyCampaignEvent(log.action),
    });
  }

  // Fallback for any campaign created/approved prior to audit capture
  for (const camp of campaigns) {
    const campLabel = `${camp.name} (${camp.code})`;
    if (!recordedCreate.has(camp.id) && inDateRange(camp.createdAt)) {
      const creator = resolveStaff(camp.createdBy);
      rawItems.push({
        id: `${camp.id}-created-fallback`,
        area: 'CAMPAIGNS',
        action: 'CAMPAIGN_CREATED',
        actorName: creator.name,
        actorRole: creator.role,
        targetId: camp.id,
        targetName: campLabel,
        summaryEn: `Campaign ${campLabel} created by ${creator.name}.`,
        summaryAm: `ዘመቻ ${campLabel} ተፈጥሯል በ${creator.name}።`,
        changes: [],
        createdAt: camp.createdAt.toISOString(),
        _actorStaffId: creator.staffId,
        _eventType: 'CREATION',
      });
    }

    if (camp.approvedAt && !recordedApprove.has(camp.id) && inDateRange(camp.approvedAt)) {
      const approver = resolveStaff(camp.approvedBy);
      rawItems.push({
        id: `${camp.id}-approved-fallback`,
        area: 'CAMPAIGNS',
        action: 'CAMPAIGN_APPROVED',
        actorName: approver.name,
        actorRole: approver.role,
        targetId: camp.id,
        targetName: campLabel,
        summaryEn: `Campaign ${campLabel} approved by ${approver.name}${camp.approvalReference ? ` (Ref: ${camp.approvalReference})` : ''}.`,
        summaryAm: `ዘመቻ ${campLabel} ጸድቋል በ${approver.name}።`,
        changes: [],
        createdAt: camp.approvedAt.toISOString(),
        _actorStaffId: approver.staffId,
        _eventType: 'APPROVAL',
      });
    }
  }

  rawItems.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  for (const s of staffRows) {
    if (
      (s.role === AdminRole.OPERATIONS || s.role === AdminRole.CEO) &&
      !peopleMap.has(s.id)
    ) {
      peopleMap.set(s.id, `${s.fullName} (${ROLE_LABELS[s.role].en})`);
    }
  }

  const eventFilter = (query.eventType ?? 'ALL').toUpperCase();
  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredItems = rawItems
    .filter((item) => {
      if (
        eventFilter === 'CREATION' ||
        eventFilter === 'APPROVAL' ||
        eventFilter === 'DRAW' ||
        eventFilter === 'WINNER' ||
        eventFilter === 'LIFECYCLE'
      ) {
        if (item._eventType !== eventFilter) return false;
      }
      if (personFilter && personFilter !== 'all') {
        const selectedStaff = staffRows.find((s) => s.id.toLowerCase() === personFilter);
        const matchStaff = item._actorStaffId?.toLowerCase() === personFilter;
        const matchName = selectedStaff
          ? item.actorName.toLowerCase() === selectedStaff.fullName.toLowerCase()
          : item.actorName.toLowerCase().includes(personFilter);
        if (!matchStaff && !matchName) return false;
      }
      if (searchFilter) {
        const changesText = item.changes
          .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
          .join(' ');
        const hay =
          `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${item.targetName} ${changesText}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map(({ _actorStaffId: _a, _eventType: _e, ...rest }) => rest);

  const campaignSummaries: CampaignLifecycleSummaryRecord[] = campaigns
    .filter((c) => {
      if (searchFilter) {
        const hay =
          `${c.name} ${c.code} ${c.status} ${c.approvalReference ?? ''}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map((c) => {
      const creator = resolveStaff(c.createdBy);
      const approver = resolveStaff(c.approvedBy);
      return {
        campaignId: c.id,
        name: c.name,
        code: c.code,
        status: c.status,
        createdByName: creator.name,
        createdAt: c.createdAt.toISOString(),
        approvedByName: approver.name,
        approvedAt: c.approvedAt ? c.approvedAt.toISOString() : null,
        approvalReference: c.approvalReference ?? null,
        frozenCount: c.draws.length,
        drawnCount: c.draws.filter((d) => d.drawStatus === 'COMPLETED').length,
        verifiedWinnersCount: c.winners.filter(
          (w) => w.verificationStatus === 'VERIFIED',
        ).length,
        awardedWinnersCount: c.winners.filter(
          (w) => w.awardStatus === 'HANDED_OVER',
        ).length,
      };
    });

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    campaigns: campaignSummaries,
    items: filteredItems.slice(offset, offset + pageSize),
    people: Array.from(peopleMap.entries()).map(([id, label]) => ({
      id,
      label,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}


const WITHDRAWAL_ACTIONS = [
  'WITHDRAWAL_REQUESTED',
  'WITHDRAWAL_STATUS_UPDATED',
  'WITHDRAWAL_GATEWAY_TIMEOUT',
];

const REFUND_ACTIONS = [
  'REFUND_REQUEST_CREATED',
  'REFUND_REQUEST_APPROVED',
  'REFUND_REQUEST_REJECTED',
  'REFUND_REQUEST_COMPLETED',
];

const TX_STATUS_LABELS: Record<string, { en: string; am: string }> = {
  PENDING: { en: 'Pending', am: 'በመጠባበቅ ላይ' },
  PROCESSING: { en: 'Processing', am: 'በሂደት ላይ' },
  COMPLETED: { en: 'Completed', am: 'ተጠናቋል' },
  FAILED: { en: 'Failed', am: 'ውድቅ / አልተሳካም' },
};

const REFUND_STATUS_LABELS: Record<string, { en: string; am: string }> = {
  PENDING: { en: 'Pending Review', am: 'ግምገማ በመጠባበቅ' },
  APPROVED: { en: 'Approved', am: 'ጸድቋል' },
  REJECTED: { en: 'Rejected', am: 'ውድቅ ተደርጓል' },
  COMPLETED: { en: 'Completed', am: 'ተጠናቋል' },
};

const WITHDRAWAL_DIFF_LABELS: Record<string, { en: string; am: string }> = {
  status: { en: 'Withdrawal status', am: 'የወጪ ሁኔታ' },
  amount: { en: 'Amount', am: 'መጠን' },
  payoutAccount: { en: 'Payout account', am: 'የክፍያ መለያ' },
  reference: { en: 'Reference / Destination', am: 'ማጣቀሻ / መለያ' },
  failureReason: { en: 'Failure reason', am: 'የውድቀት ምክንያት' },
  driverBalance: { en: 'Driver wallet balance', am: 'የሹፌር ቀሪ ሂሳብ' },
};

const REFUND_DIFF_LABELS: Record<string, { en: string; am: string }> = {
  status: { en: 'Refund status', am: 'የተመላሽ ሁኔታ' },
  grossAmount: { en: 'Gross amount', am: 'ጠቅላላ መጠን' },
  driverNetReversal: { en: 'Driver net reversal', am: 'ከሹፌር የተቀነሰ' },
  commissionReversal: { en: 'Commission reversal', am: 'የኮሚሽን ተመላሽ' },
  reviewNote: { en: 'Review note', am: 'የግምገማ ማስታወሻ' },
  transferReference: { en: 'Transfer reference', am: 'የዝውውር ማጣቀሻ' },
  driverBalanceShortfall: { en: 'Driver balance shortfall', am: 'የሂሳብ እጥረት' },
};

function formatWithdrawalVal(key: string, val: unknown, lang: 'en' | 'am'): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  const s = String(val);
  if (key === 'status' && TX_STATUS_LABELS[s]) {
    return TX_STATUS_LABELS[s][lang];
  }
  if (key === 'amount' || key === 'driverBalance') {
    const n = Number(val);
    if (Number.isFinite(n)) return `${n.toFixed(2)} ${lang === 'am' ? 'ብር' : 'Birr'}`;
  }
  if (key === 'payoutAccount' || key === 'reference') {
    return maskAccountNumber(s);
  }
  return s;
}

function formatRefundVal(key: string, val: unknown, lang: 'en' | 'am'): string {
  if (val === null || val === undefined || val === '') {
    return lang === 'am' ? NOT_RECORDED_AM : NOT_RECORDED_EN;
  }
  const s = String(val);
  if (key === 'status' && REFUND_STATUS_LABELS[s]) {
    return REFUND_STATUS_LABELS[s][lang];
  }
  if (
    key === 'grossAmount' ||
    key === 'driverNetReversal' ||
    key === 'commissionReversal' ||
    key === 'driverBalanceShortfall'
  ) {
    const n = Number(val);
    if (Number.isFinite(n)) return `${n.toFixed(2)} ${lang === 'am' ? 'ብር' : 'Birr'}`;
  }
  if (Array.isArray(val)) return val.join(', ');
  return s;
}

export async function getWithdrawalsHistory(
  query: WithdrawalsHistoryQuery,
): Promise<WithdrawalsHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
  const { byKey: staffByKey } = buildStaffLookupMaps(staffRows);

  const txWhere: Prisma.TransactionWhereInput = { type: 'WITHDRAWAL' };
  if (query.driverId) {
    txWhere.driverId = query.driverId;
  }

  const withdrawals = await prisma.transaction.findMany({
    where: txWhere,
    orderBy: [{ createdAt: 'desc' }],
    include: {
      driver: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          driverCode: true,
          plateNumber: true,
        },
      },
    },
  });

  const txById = new Map(withdrawals.map((t) => [t.id, t]));
  const driverByKey = new Map<string, NonNullable<(typeof withdrawals)[number]['driver']>>();
  for (const w of withdrawals) {
    if (w.driver) {
      driverByKey.set(w.driver.id, w.driver);
      driverByKey.set(w.driver.driverCode, w.driver);
      driverByKey.set(w.driver.phone, w.driver);
    }
  }

  const allLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { targetType: 'WITHDRAWAL' },
        { action: { in: WITHDRAWAL_ACTIONS } },
      ],
      status: 'SUCCESS',
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const resolveActor = (actorType: string, actorId?: string | null) => {
    if (!actorId) {
      return { name: NOT_RECORDED_EN, role: null as AdminRole | null, staffId: null as string | null };
    }
    if (actorType === 'ADMIN') {
      const staff = staffByKey.get(actorId) ?? staffByKey.get(actorId.toLowerCase());
      if (staff) return { name: staff.fullName, role: staff.role, staffId: staff.id };
      return { name: maskPhone(actorId), role: null as AdminRole | null, staffId: null as string | null };
    }
    const drv = driverByKey.get(actorId);
    if (drv) return { name: `${drv.fullName} (Driver)`, role: null as AdminRole | null, staffId: null as string | null };
    return { name: maskPhone(actorId), role: null as AdminRole | null, staffId: null as string | null };
  };

  const dateWhere = buildDateWhere(query);
  const inDateRange = (dt: Date) => {
    if (!dateWhere) return true;
    const ms = dt.getTime();
    if (dateWhere.gte instanceof Date && ms < dateWhere.gte.getTime()) return false;
    if (dateWhere.lte instanceof Date && ms > dateWhere.lte.getTime()) return false;
    return true;
  };

  const requestedLogged = new Set<string>();
  const statusUpdatedLogged = new Set<string>();

  type InternalWithdrawalItem = ReadableHistoryItem & {
    _actorStaffId: string | null;
    _txStatus: string | null;
    _driverId: string | null;
  };

  const rawItems: InternalWithdrawalItem[] = [];
  const peopleMap = new Map<string, string>();

  for (const log of allLogs) {
    const tx = log.targetId ? txById.get(log.targetId) : undefined;
    if (query.driverId && (!tx || tx.driverId !== query.driverId)) {
      continue;
    }

    if (log.targetId) {
      if (log.action === 'WITHDRAWAL_REQUESTED') requestedLogged.add(log.targetId);
      if (log.action === 'WITHDRAWAL_STATUS_UPDATED') statusUpdatedLogged.add(log.targetId);
    }

    if (!inDateRange(log.createdAt)) continue;

    const actor = resolveActor(log.actorType, log.actorId);
    if (actor.staffId) {
      const roleLabel = actor.role ? ROLE_LABELS[actor.role].en : '';
      peopleMap.set(
        actor.staffId,
        roleLabel ? `${actor.name} (${roleLabel})` : actor.name,
      );
    }

    const parsedPrev = parseJsonRecord(log.previousValues);
    const parsedNext = parseJsonRecord(log.newValues);
    const driverLabel = tx?.driver
      ? `${tx.driver.fullName} (#${tx.driver.driverCode})`
      : NOT_RECORDED_EN;
    const amtNum = tx
      ? Number(tx.amount)
      : Number(parsedNext?.amount ?? parsedPrev?.amount);
    const amtEn = Number.isFinite(amtNum) ? `${amtNum.toFixed(2)} Birr` : NOT_RECORDED_EN;
    const amtAm = Number.isFinite(amtNum) ? `${amtNum.toFixed(2)} ብር` : NOT_RECORDED_AM;

    const changes: HistoryChangeDiff[] = [];
    for (const key of Object.keys(WITHDRAWAL_DIFF_LABELS)) {
      const hasPrev = parsedPrev && key in parsedPrev;
      const hasNext = parsedNext && key in parsedNext;
      if (!hasPrev && !hasNext) continue;
      const oldVal = hasPrev ? parsedPrev![key] : null;
      const newVal = hasNext ? parsedNext![key] : null;
      if (JSON.stringify(oldVal) === JSON.stringify(newVal)) continue;
      const meta = WITHDRAWAL_DIFF_LABELS[key];
      changes.push({
        field: key,
        labelEn: meta.en,
        labelAm: meta.am,
        oldValue: formatWithdrawalVal(key, oldVal, 'en'),
        newValue: formatWithdrawalVal(key, newVal, 'en'),
      });
    }

    let summaryEn = '';
    let summaryAm = '';

    if (log.action === 'WITHDRAWAL_REQUESTED') {
      const dest =
        typeof parsedNext?.payoutAccount === 'string' && parsedNext.payoutAccount
          ? maskAccountNumber(parsedNext.payoutAccount)
          : tx?.reference
            ? maskAccountNumber(tx.reference)
            : NOT_RECORDED_EN;
      summaryEn = `Withdrawal of ${amtEn} requested for ${driverLabel} to ${dest} (Status: Pending) by ${actor.name}.`;
      summaryAm = `ለ${driverLabel} የ${amtAm} የገንዘብ ማውጣት ጥያቄ ወደ ${dest} ቀርቧል (ሁኔታ፡ በመጠባበቅ ላይ) በ${actor.name}።`;
    } else if (log.action === 'WITHDRAWAL_GATEWAY_TIMEOUT') {
      summaryEn = `Payout gateway timeout recorded while withdrawal of ${amtEn} for ${driverLabel} stayed Processing.`;
      summaryAm = `ለ${driverLabel} የ${amtAm} ክፍያ በሂደት ላይ እያለ የጌትዌይ ጊዜ ማለፍ ተመዝግቧል።`;
    } else {
      const oldSt = formatWithdrawalVal('status', parsedPrev?.status, 'en');
      const newSt = formatWithdrawalVal('status', parsedNext?.status ?? tx?.status, 'en');
      const oldAm = formatWithdrawalVal('status', parsedPrev?.status, 'am');
      const newAm = formatWithdrawalVal('status', parsedNext?.status ?? tx?.status, 'am');
      const refStr =
        typeof parsedNext?.reference === 'string' && parsedNext.reference
          ? ` Ref: ${maskAccountNumber(parsedNext.reference)}.`
          : '';
      const reasonStr =
        typeof parsedNext?.failureReason === 'string' && parsedNext.failureReason
          ? ` Reason: ${parsedNext.failureReason}.`
          : '';
      const reasonAm =
        typeof parsedNext?.failureReason === 'string' && parsedNext.failureReason
          ? ` ምክንያት፡ ${parsedNext.failureReason}።`
          : '';
      summaryEn = `Withdrawal ${amtEn} for ${driverLabel} changed from ${oldSt} to ${newSt} by ${actor.name}.${refStr}${reasonStr}`;
      summaryAm = `ለ${driverLabel} የ${amtAm} ወጪ ሁኔታ ከ${oldAm} ወደ ${newAm} ተቀይሯል በ${actor.name}።${reasonAm}`;
    }

    rawItems.push({
      id: log.id,
      area: 'REFUNDS_WITHDRAWALS',
      action: log.action,
      actorName: actor.name,
      actorRole: actor.role,
      targetId: log.targetId ?? null,
      targetName: `${driverLabel} · ${amtEn}`,
      summaryEn,
      summaryAm,
      changes,
      createdAt: log.createdAt.toISOString(),
      _actorStaffId: actor.staffId,
      _txStatus:
        typeof parsedNext?.status === 'string'
          ? parsedNext.status
          : tx?.status ?? null,
      _driverId: tx?.driverId ?? null,
    });
  }

  // Fallback for pre-audit withdrawal transactions
  for (const tx of withdrawals) {
    const driverLabel = tx.driver
      ? `${tx.driver.fullName} (#${tx.driver.driverCode})`
      : NOT_RECORDED_EN;
    const amtEn = `${Number(tx.amount).toFixed(2)} Birr`;
    const amtAm = `${Number(tx.amount).toFixed(2)} ብር`;

    if (!requestedLogged.has(tx.id) && inDateRange(tx.createdAt)) {
      const dest = tx.reference ? maskAccountNumber(tx.reference) : NOT_RECORDED_EN;
      rawItems.push({
        id: `${tx.id}-req-fallback`,
        area: 'REFUNDS_WITHDRAWALS',
        action: 'WITHDRAWAL_REQUESTED',
        actorName: tx.driver ? `${tx.driver.fullName} (Driver)` : NOT_RECORDED_EN,
        actorRole: null,
        targetId: tx.id,
        targetName: `${driverLabel} · ${amtEn}`,
        summaryEn: `Withdrawal of ${amtEn} requested for ${driverLabel} to ${dest} (Status: Pending).`,
        summaryAm: `ለ${driverLabel} የ${amtAm} የገንዘብ ማውጣት ጥያቄ ቀርቧል።`,
        changes: [],
        createdAt: tx.createdAt.toISOString(),
        _actorStaffId: null,
        _txStatus: 'PENDING',
        _driverId: tx.driverId,
      });
    }

    const fallbackUpdateDate =
      tx.completedAt ?? tx.balanceRestoredAt ?? tx.processedAt ?? tx.createdAt;
    if (
      tx.status !== 'PENDING' &&
      !statusUpdatedLogged.has(tx.id) &&
      inDateRange(fallbackUpdateDate)
    ) {
      const stEn = formatWithdrawalVal('status', tx.status, 'en');
      const stAm = formatWithdrawalVal('status', tx.status, 'am');
      rawItems.push({
        id: `${tx.id}-status-fallback`,
        area: 'REFUNDS_WITHDRAWALS',
        action: 'WITHDRAWAL_STATUS_UPDATED',
        actorName: NOT_RECORDED_EN,
        actorRole: null,
        targetId: tx.id,
        targetName: `${driverLabel} · ${amtEn}`,
        summaryEn: `Withdrawal ${amtEn} for ${driverLabel} updated to ${stEn} (staff: ${NOT_RECORDED_EN}).`,
        summaryAm: `ለ${driverLabel} የ${amtAm} ወጪ ወደ ${stAm} ተቀይሯል (${NOT_RECORDED_AM})።`,
        changes: [],
        createdAt: fallbackUpdateDate.toISOString(),
        _actorStaffId: null,
        _txStatus: tx.status,
        _driverId: tx.driverId,
      });
    }
  }

  rawItems.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  for (const s of staffRows) {
    if (s.role === AdminRole.FINANCE && !peopleMap.has(s.id)) {
      peopleMap.set(s.id, `${s.fullName} (${ROLE_LABELS[s.role].en})`);
    }
  }

  const statusFilter = (query.status ?? 'ALL').toUpperCase();
  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredItems = rawItems
    .filter((item) => {
      if (
        statusFilter === 'PENDING' ||
        statusFilter === 'PROCESSING' ||
        statusFilter === 'COMPLETED' ||
        statusFilter === 'FAILED'
      ) {
        if (item._txStatus !== statusFilter) return false;
      }
      if (personFilter && personFilter !== 'all') {
        const selectedStaff = staffRows.find((s) => s.id.toLowerCase() === personFilter);
        const matchStaff = item._actorStaffId?.toLowerCase() === personFilter;
        const matchName = selectedStaff
          ? item.actorName.toLowerCase() === selectedStaff.fullName.toLowerCase()
          : item.actorName.toLowerCase().includes(personFilter);
        if (!matchStaff && !matchName) return false;
      }
      if (searchFilter) {
        const changesText = item.changes
          .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
          .join(' ');
        const hay =
          `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${item.targetName} ${changesText}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map(({ _actorStaffId: _a, _txStatus: _s, _driverId: _d, ...rest }) => rest);

  const summaries: WithdrawalSummaryRecord[] = withdrawals
    .filter((w) => {
      if (
        statusFilter === 'PENDING' ||
        statusFilter === 'PROCESSING' ||
        statusFilter === 'COMPLETED' ||
        statusFilter === 'FAILED'
      ) {
        if (w.status !== statusFilter) return false;
      }
      if (searchFilter) {
        const hay =
          `${w.driver?.fullName ?? ''} ${w.driver?.driverCode ?? ''} ${Number(w.amount).toFixed(2)} ${w.status} ${w.failureReason ?? ''}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map((w) => ({
      transactionId: w.id,
      driverId: w.driverId,
      driverName: w.driver?.fullName ?? NOT_RECORDED_EN,
      driverCode: w.driver?.driverCode ?? '',
      maskedPhone: w.driver ? maskPhone(w.driver.phone) : NOT_RECORDED_EN,
      amount: `${Number(w.amount).toFixed(2)} Birr`,
      status: w.status,
      maskedPayoutAccount: w.reference ? maskAccountNumber(w.reference) : null,
      failureReason: w.failureReason ?? null,
      requestedAt: w.createdAt.toISOString(),
      updatedAt: (
        w.completedAt ??
        w.balanceRestoredAt ??
        w.processedAt ??
        w.createdAt
      ).toISOString(),
    }));

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    withdrawals: summaries,
    items: filteredItems.slice(offset, offset + pageSize),
    people: Array.from(peopleMap.entries()).map(([id, label]) => ({
      id,
      label,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getRefundsHistory(
  query: RefundsHistoryQuery,
): Promise<RefundsHistoryResponse> {
  const staffRows = await prisma.adminAccount.findMany({
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
  const { byId: staffById, byKey: staffByKey } = buildStaffLookupMaps(staffRows);

  const refundWhere: Prisma.RefundRequestWhereInput = {};
  if (query.requestedById) refundWhere.requestedById = query.requestedById;
  if (query.passengerId) refundWhere.passengerId = query.passengerId;
  if (query.refundId) refundWhere.id = query.refundId;

  const refunds = await prisma.refundRequest.findMany({
    where: refundWhere,
    orderBy: [{ createdAt: 'desc' }],
    include: {
      driver: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          driverCode: true,
        },
      },
      passenger: {
        select: { id: true, fullName: true, phone: true },
      },
      requestedBy: { select: { id: true, fullName: true, role: true } },
      reviewedBy: { select: { id: true, fullName: true, role: true } },
      completedBy: { select: { id: true, fullName: true, role: true } },
    },
  });

  const refundById = new Map(refunds.map((r) => [r.id, r]));
  const isScoped = Boolean(query.requestedById || query.passengerId || query.refundId);

  const allLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { targetType: 'REFUND_REQUEST' },
        { action: { in: REFUND_ACTIONS } },
      ],
      status: 'SUCCESS',
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const resolveStaff = (actorId?: string | null) => {
    if (!actorId) {
      return { name: NOT_RECORDED_EN, role: null as AdminRole | null, staffId: null as string | null };
    }
    const staff = staffByKey.get(actorId) ?? staffByKey.get(actorId.toLowerCase());
    if (staff) return { name: staff.fullName, role: staff.role, staffId: staff.id };
    return { name: maskPhone(actorId), role: null as AdminRole | null, staffId: null as string | null };
  };

  const dateWhere = buildDateWhere(query);
  const inDateRange = (dt: Date) => {
    if (!dateWhere) return true;
    const ms = dt.getTime();
    if (dateWhere.gte instanceof Date && ms < dateWhere.gte.getTime()) return false;
    if (dateWhere.lte instanceof Date && ms > dateWhere.lte.getTime()) return false;
    return true;
  };

  const createdLogged = new Set<string>();
  const reviewedLogged = new Set<string>();
  const completedLogged = new Set<string>();

  type InternalRefundItem = ReadableHistoryItem & {
    _actorStaffId: string | null;
    _refundStatus: string | null;
  };

  const rawItems: InternalRefundItem[] = [];
  const peopleMap = new Map<string, string>();

  for (const log of allLogs) {
    const refund = log.targetId ? refundById.get(log.targetId) : undefined;
    if (isScoped && !refund) {
      continue;
    }

    if (log.targetId) {
      if (log.action === 'REFUND_REQUEST_CREATED') createdLogged.add(log.targetId);
      if (
        log.action === 'REFUND_REQUEST_APPROVED' ||
        log.action === 'REFUND_REQUEST_REJECTED'
      ) {
        reviewedLogged.add(log.targetId);
      }
      if (log.action === 'REFUND_REQUEST_COMPLETED') completedLogged.add(log.targetId);
    }

    if (!inDateRange(log.createdAt)) continue;

    const actor = resolveStaff(log.actorId);
    if (actor.staffId && !query.passengerId) {
      const roleLabel = actor.role ? ROLE_LABELS[actor.role].en : '';
      peopleMap.set(
        actor.staffId,
        roleLabel ? `${actor.name} (${roleLabel})` : actor.name,
      );
    }

    const parsedPrev = parseJsonRecord(log.previousValues);
    const parsedNext = parseJsonRecord(log.newValues);

    const orderRef =
      refund?.merchOrderId ??
      (typeof parsedNext?.merchOrderId === 'string' && parsedNext.merchOrderId
        ? parsedNext.merchOrderId
        : NOT_RECORDED_EN);
    const grossNum = refund
      ? Number(refund.grossAmount)
      : Number(parsedNext?.grossAmount);
    const amtEn = Number.isFinite(grossNum) ? `${grossNum.toFixed(2)} Birr` : NOT_RECORDED_EN;
    const amtAm = Number.isFinite(grossNum) ? `${grossNum.toFixed(2)} ብር` : NOT_RECORDED_AM;

    const changes: HistoryChangeDiff[] = [];
    for (const key of Object.keys(REFUND_DIFF_LABELS)) {
      const hasPrev = parsedPrev && key in parsedPrev;
      const hasNext = parsedNext && key in parsedNext;
      if (!hasPrev && !hasNext) continue;
      const oldVal = hasPrev ? parsedPrev![key] : null;
      const newVal = hasNext ? parsedNext![key] : null;
      if (JSON.stringify(oldVal) === JSON.stringify(newVal)) continue;
      const meta = REFUND_DIFF_LABELS[key];
      changes.push({
        field: key,
        labelEn: meta.en,
        labelAm: meta.am,
        oldValue: formatRefundVal(key, oldVal, 'en'),
        newValue: formatRefundVal(key, newVal, 'en'),
      });
    }

    let summaryEn = '';
    let summaryAm = '';

    if (log.action === 'REFUND_REQUEST_CREATED') {
      const reason =
        typeof parsedNext?.reason === 'string' && parsedNext.reason
          ? parsedNext.reason
          : refund?.reason ?? null;
      summaryEn = `Refund request for order ${orderRef} (${amtEn}) submitted (Status: Pending Review) by ${actor.name}.${reason ? ` Reason: ${reason}.` : ''}`;
      summaryAm = `ለትዕዛዝ ${orderRef} (${amtAm}) የተመላሽ ጥያቄ ቀርቧል (ሁኔታ፡ ግምገማ በመጠባበቅ) በ${actor.name}።${reason ? ` ምክንያት፡ ${reason}።` : ''}`;
    } else if (log.action === 'REFUND_REQUEST_APPROVED') {
      const oldSt = formatRefundVal('status', parsedPrev?.status ?? 'PENDING', 'en');
      const oldAm = formatRefundVal('status', parsedPrev?.status ?? 'PENDING', 'am');
      const note =
        typeof parsedNext?.reviewNote === 'string' && parsedNext.reviewNote
          ? parsedNext.reviewNote
          : null;
      summaryEn = `Refund request ${orderRef} (${amtEn}) changed from ${oldSt} to Approved by ${actor.name}.${note ? ` Note: ${note}.` : ''}`;
      summaryAm = `የተመላሽ ጥያቄ ${orderRef} (${amtAm}) ከ${oldAm} ወደ ጸድቋል ተቀይሯል በ${actor.name}።${note ? ` ማስታወሻ፡ ${note}።` : ''}`;
    } else if (log.action === 'REFUND_REQUEST_REJECTED') {
      const oldSt = formatRefundVal('status', parsedPrev?.status ?? 'PENDING', 'en');
      const oldAm = formatRefundVal('status', parsedPrev?.status ?? 'PENDING', 'am');
      const note =
        typeof parsedNext?.reviewNote === 'string' && parsedNext.reviewNote
          ? parsedNext.reviewNote
          : null;
      summaryEn = `Refund request ${orderRef} (${amtEn}) changed from ${oldSt} to Rejected by ${actor.name}.${note ? ` Reason: ${note}.` : ''}`;
      summaryAm = `የተመላሽ ጥያቄ ${orderRef} (${amtAm}) ከ${oldAm} ወደ ውድቅ ተደርጓል ተቀይሯል በ${actor.name}።${note ? ` ምክንያት፡ ${note}።` : ''}`;
    } else {
      const oldSt = formatRefundVal('status', parsedPrev?.status ?? 'APPROVED', 'en');
      const oldAm = formatRefundVal('status', parsedPrev?.status ?? 'APPROVED', 'am');
      const ref =
        typeof parsedNext?.transferReference === 'string' &&
        parsedNext.transferReference
          ? parsedNext.transferReference
          : refund?.transferReference ?? null;
      summaryEn = `Refund request ${orderRef} (${amtEn}) changed from ${oldSt} to Completed by ${actor.name}.${ref ? ` Transfer Ref: ${ref}.` : ''}`;
      summaryAm = `የተመላሽ ጥያቄ ${orderRef} (${amtAm}) ከ${oldAm} ወደ ተጠናቋል ተቀይሯል በ${actor.name}።${ref ? ` ማጣቀሻ፡ ${ref}።` : ''}`;
    }

    rawItems.push({
      id: log.id,
      area: 'REFUNDS_WITHDRAWALS',
      action: log.action,
      actorName: actor.name,
      actorRole: actor.role,
      targetId: log.targetId ?? null,
      targetName: `${orderRef} · ${amtEn}`,
      summaryEn,
      summaryAm,
      changes,
      createdAt: log.createdAt.toISOString(),
      _actorStaffId: actor.staffId,
      _refundStatus:
        typeof parsedNext?.status === 'string'
          ? parsedNext.status
          : refund?.status ?? null,
    });
  }

  // Fallback milestones for pre-audit RefundRequest rows
  for (const r of refunds) {
    const amtEn = `${Number(r.grossAmount).toFixed(2)} Birr`;
    const amtAm = `${Number(r.grossAmount).toFixed(2)} ብር`;
    const reqBy = r.requestedBy ?? staffById.get(r.requestedById);
    const revBy = r.reviewedBy ?? (r.reviewedById ? staffById.get(r.reviewedById) : undefined);
    const compBy = r.completedBy ?? (r.completedById ? staffById.get(r.completedById) : undefined);

    if (!createdLogged.has(r.id) && inDateRange(r.createdAt)) {
      const name = reqBy?.fullName ?? NOT_RECORDED_EN;
      rawItems.push({
        id: `${r.id}-created-fallback`,
        area: 'REFUNDS_WITHDRAWALS',
        action: 'REFUND_REQUEST_CREATED',
        actorName: name,
        actorRole: reqBy?.role ?? null,
        targetId: r.id,
        targetName: `${r.merchOrderId} · ${amtEn}`,
        summaryEn: `Refund request for order ${r.merchOrderId} (${amtEn}) submitted by ${name}. Reason: ${r.reason}.`,
        summaryAm: `ለትዕዛዝ ${r.merchOrderId} (${amtAm}) የተመላሽ ጥያቄ ቀርቧል በ${name}።`,
        changes: [],
        createdAt: r.createdAt.toISOString(),
        _actorStaffId: r.requestedById,
        _refundStatus: 'PENDING',
      });
    }

    if (r.reviewedAt && !reviewedLogged.has(r.id) && inDateRange(r.reviewedAt)) {
      const isRejected = r.status === 'REJECTED';
      const name = revBy?.fullName ?? NOT_RECORDED_EN;
      rawItems.push({
        id: `${r.id}-reviewed-fallback`,
        area: 'REFUNDS_WITHDRAWALS',
        action: isRejected ? 'REFUND_REQUEST_REJECTED' : 'REFUND_REQUEST_APPROVED',
        actorName: name,
        actorRole: revBy?.role ?? null,
        targetId: r.id,
        targetName: `${r.merchOrderId} · ${amtEn}`,
        summaryEn: `Refund request ${r.merchOrderId} (${amtEn}) changed from Pending Review to ${isRejected ? 'Rejected' : 'Approved'} by ${name}.`,
        summaryAm: `የተመላሽ ጥያቄ ${r.merchOrderId} (${amtAm}) ወደ ${isRejected ? 'ውድቅ ተደርጓል' : 'ጸድቋል'} ተቀይሯል በ${name}።`,
        changes: [],
        createdAt: r.reviewedAt.toISOString(),
        _actorStaffId: r.reviewedById,
        _refundStatus: isRejected ? 'REJECTED' : 'APPROVED',
      });
    }

    if (r.completedAt && !completedLogged.has(r.id) && inDateRange(r.completedAt)) {
      const name = compBy?.fullName ?? NOT_RECORDED_EN;
      rawItems.push({
        id: `${r.id}-completed-fallback`,
        area: 'REFUNDS_WITHDRAWALS',
        action: 'REFUND_REQUEST_COMPLETED',
        actorName: name,
        actorRole: compBy?.role ?? null,
        targetId: r.id,
        targetName: `${r.merchOrderId} · ${amtEn}`,
        summaryEn: `Refund request ${r.merchOrderId} (${amtEn}) changed from Approved to Completed by ${name}.${r.transferReference ? ` Transfer Ref: ${r.transferReference}.` : ''}`,
        summaryAm: `የተመላሽ ጥያቄ ${r.merchOrderId} (${amtAm}) ወደ ተጠናቋል ተቀይሯል በ${name}።`,
        changes: [],
        createdAt: r.completedAt.toISOString(),
        _actorStaffId: r.completedById,
        _refundStatus: 'COMPLETED',
      });
    }
  }

  rawItems.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  if (!query.requestedById && !query.passengerId) {
    for (const s of staffRows) {
      if (
        (s.role === AdminRole.FINANCE ||
          s.role === AdminRole.CEO ||
          s.role === AdminRole.OPERATIONS) &&
        !peopleMap.has(s.id)
      ) {
        peopleMap.set(s.id, `${s.fullName} (${ROLE_LABELS[s.role].en})`);
      }
    }
  }

  const statusFilter = (query.status ?? 'ALL').toUpperCase();
  const personFilter = query.person?.trim().toLowerCase();
  const searchFilter = query.search?.trim().toLowerCase();

  const filteredItems = rawItems
    .filter((item) => {
      if (
        statusFilter === 'PENDING' ||
        statusFilter === 'APPROVED' ||
        statusFilter === 'REJECTED' ||
        statusFilter === 'COMPLETED'
      ) {
        if (item._refundStatus !== statusFilter) return false;
      }
      if (personFilter && personFilter !== 'all') {
        const selectedStaff = staffRows.find((s) => s.id.toLowerCase() === personFilter);
        const matchStaff = item._actorStaffId?.toLowerCase() === personFilter;
        const matchName = selectedStaff
          ? item.actorName.toLowerCase() === selectedStaff.fullName.toLowerCase()
          : item.actorName.toLowerCase().includes(personFilter);
        if (!matchStaff && !matchName) return false;
      }
      if (searchFilter) {
        const changesText = item.changes
          .map((c) => `${c.labelEn} ${c.oldValue} ${c.newValue}`)
          .join(' ');
        const hay =
          `${item.summaryEn} ${item.summaryAm} ${item.actorName} ${item.targetName} ${changesText}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map(({ _actorStaffId: _a, _refundStatus: _s, ...rest }) => rest);

  const summaries: RefundSummaryRecord[] = refunds
    .filter((r) => {
      if (
        statusFilter === 'PENDING' ||
        statusFilter === 'APPROVED' ||
        statusFilter === 'REJECTED' ||
        statusFilter === 'COMPLETED'
      ) {
        if (r.status !== statusFilter) return false;
      }
      if (searchFilter) {
        const hay =
          `${r.merchOrderId} ${r.driver?.fullName ?? ''} ${r.driver?.driverCode ?? ''} ${r.passenger?.fullName ?? ''} ${r.reason} ${r.status} ${r.transferReference ?? ''}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    })
    .map((r) => ({
      refundId: r.id,
      merchOrderId: r.merchOrderId,
      driverName: r.driver?.fullName ?? NOT_RECORDED_EN,
      driverCode: r.driver?.driverCode ?? '',
      maskedDriverPhone: r.driver ? maskPhone(r.driver.phone) : NOT_RECORDED_EN,
      passengerName: r.passenger?.fullName ?? null,
      maskedPassengerPhone: r.passenger?.phone
        ? maskPhone(r.passenger.phone)
        : null,
      grossAmount: `${Number(r.grossAmount).toFixed(2)} Birr`,
      status: r.status,
      reason: r.reason,
      requestedByName:
        r.requestedBy?.fullName ??
        staffById.get(r.requestedById)?.fullName ??
        NOT_RECORDED_EN,
      reviewedByName:
        r.reviewedBy?.fullName ??
        (r.reviewedById ? staffById.get(r.reviewedById)?.fullName : undefined) ??
        NOT_RECORDED_EN,
      completedByName:
        r.completedBy?.fullName ??
        (r.completedById ? staffById.get(r.completedById)?.fullName : undefined) ??
        NOT_RECORDED_EN,
      transferReference: r.transferReference ?? null,
      requestedAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    }));

  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 15));
  const total = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(query.page) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    refunds: summaries,
    items: filteredItems.slice(offset, offset + pageSize),
    people: Array.from(peopleMap.entries()).map(([id, label]) => ({
      id,
      label,
    })),
    total,
    page,
    pageSize,
    totalPages,
  };
}
