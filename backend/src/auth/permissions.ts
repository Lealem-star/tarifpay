import { AdminRole } from '@prisma/client';

export const USER_TYPES = ['PASSENGER', 'DRIVER', 'STAFF'] as const;
export type AppUserType = (typeof USER_TYPES)[number];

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

export const STAFF_ROLE_PERMISSIONS: Record<
  AdminRole,
  readonly StaffPermission[]
> = {
  // System Admin: staff team management, audit logs, security & platform oversight
  SUPER_ADMIN: [
    'DASHBOARD_VIEW',
    'DRIVERS_VIEW',
    'DRIVERS_VERIFY',
    'PASSENGERS_VIEW',
    'CAMPAIGNS_VIEW',
    'CAMPAIGNS_PREPARE',
    'CAMPAIGNS_APPROVE',
    'CAMPAIGNS_DRAW',
    'CAMPAIGNS_REPORTS_VIEW',
    'TRANSACTIONS_VIEW',
    'FINANCIAL_SUMMARY_VIEW',
    'WITHDRAWALS_RECONCILE',
    'REFUNDS_REQUEST',
    'REFUNDS_APPROVE',
    'AUDIT_LOGS_VIEW',
    'STAFF_MANAGE',
    'SETTINGS_MANAGE',
  ],
  // CEO: executive oversight, campaign approvals & draws, refund approvals, audit logs
  CEO: [
    'DASHBOARD_VIEW',
    'DRIVERS_VIEW',
    'CAMPAIGNS_VIEW',
    'CAMPAIGNS_APPROVE',
    'CAMPAIGNS_DRAW',
    'CAMPAIGNS_REPORTS_VIEW',
    'TRANSACTIONS_VIEW',
    'FINANCIAL_SUMMARY_VIEW',
    'REFUNDS_APPROVE',
    'AUDIT_LOGS_VIEW',
  ],
  // Operational Officer: fleet verification, trips, passengers, draft campaigns & refund requests
  OPERATIONS: [
    'DASHBOARD_VIEW',
    'DRIVERS_VIEW',
    'DRIVERS_VERIFY',
    'PASSENGERS_VIEW',
    'CAMPAIGNS_VIEW',
    'CAMPAIGNS_PREPARE',
    'TRANSACTIONS_VIEW',
    'REFUNDS_REQUEST',
  ],
  // Finance Officer: transactions, withdrawals, refunds, financial settings & audit logs
  FINANCE: [
    'DASHBOARD_VIEW',
    'CAMPAIGNS_VIEW',
    'CAMPAIGNS_REPORTS_VIEW',
    'TRANSACTIONS_VIEW',
    'FINANCIAL_SUMMARY_VIEW',
    'WITHDRAWALS_RECONCILE',
    'FINANCIAL_SETTINGS_MANAGE',
    'REFUNDS_REQUEST',
    'REFUNDS_APPROVE',
    'AUDIT_LOGS_VIEW',
  ],
};

export function getPermissionsForRole(role: AdminRole): StaffPermission[] {
  return [...(STAFF_ROLE_PERMISSIONS[role] ?? [])];
}

export function hasPermission(
  role: AdminRole | undefined | null,
  permission: StaffPermission,
): boolean {
  if (!role) return false;
  return STAFF_ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/**
 * Normalizes optional phone display for staff responses.
 */
export function maskPhoneForRole(
  phone: string | null | undefined,
  _role?: AdminRole | null,
): string | null {
  if (!phone) return null;
  return phone;
}
