import {
  AdminRole,
  PaymentViewMode,
  Prisma,
  RefundRequestStatus,
  TransactionStatus,
  TransactionType,
  UserType,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import {
  getPermissionsForRole,
  hasPermission,
  maskPhoneForRole,
} from '../auth/permissions';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import {
  requireAdmin,
  requirePermission,
  signAdminToken,
} from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { authRateLimiter } from '../middleware/rateLimit';
import {
  diffAuditValues,
  maskPhone,
  recordAuditLog,
  recordSensitiveAuditLog,
} from '../services/auditLog.service';
import {
  getCampaignsHistory,
  getDriversHistory,
  getMoneySettingsHistory,
  getRefundsHistory,
  getRoutesHistory,
  getStaffHistory,
  getSystemSettingsHistory,
  getWithdrawalsHistory,
} from '../services/history.service';
import { isAddisPayLiveConfigured } from '../services/addispay.service';
import {
  getCommissionConfigRecord,
  getCommissionConfigView,
  serializeCommissionConfig,
  validateCommissionInput,
} from '../services/commission.service';
import {
  approveRefundRequest,
  completeRefundRequest,
  createRefundRequest,
  rejectRefundRequest,
  serializeRefundRequest,
} from '../services/refund.service';
import { transitionWithdrawalStatus } from '../services/withdrawal.service';
import { buildDriverBootstrap } from './auth.routes';
import {
  checkBalance,
  sendBulkSms,
  sendOtp,
  sendSingleSms,
} from '../services/geezsms.service';
import {
  normalizeCarModel,
  normalizePhone,
  parseSeatsJson,
  serializeDriver,
  serializeRoute,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

function toCanonicalPhone(raw: string): string {
  const digits = normalizePhone(raw);
  if (/^[97]\d{8}$/.test(digits)) {
    return `+251${digits}`;
  }
  const allDigits = raw.replace(/\D/g, '');
  return allDigits ? `+${allDigits}` : raw.trim();
}

function buildPhoneCandidates(raw: string): string[] {
  const trimmed = raw.trim();
  const digits = normalizePhone(trimmed);
  const candidates = new Set<string>([trimmed]);
  if (digits) {
    candidates.add(digits);
    candidates.add(`0${digits}`);
    candidates.add(`251${digits}`);
    candidates.add(`+251${digits}`);
  }
  return Array.from(candidates).filter(Boolean);
}

const NON_MONEY_AUDIT_WHERE: Prisma.AuditLogWhereInput = {
  NOT: {
    OR: [
      { action: 'COMMISSION_CONFIG_UPDATED' },
      { action: { startsWith: 'WITHDRAWAL_' } },
      { action: { startsWith: 'REFUND_' } },
      {
        targetType: {
          in: ['COMMISSION_CONFIG', 'WITHDRAWAL', 'REFUND_REQUEST'],
        },
      },
    ],
  },
};

export const adminRouter = Router();

const adminLoginSchema = z.object({
  phone: z.string().trim().min(9, 'Enter a valid phone number.').max(32),
  password: z.string().min(1, 'Enter your password.'),
});

const updateDriverAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  carModel: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .transform((v) => normalizeCarModel(v) ?? v)
    .optional(),
  seatCount: z.coerce.number().int().min(1).max(60).optional(),
  plateNumber: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .transform((v) => v.toUpperCase())
    .optional(),
  isVerified: z.boolean().optional(),
  paymentMode: z.nativeEnum(PaymentViewMode).optional(),
  offlinePayments: z.boolean().optional(),
});

const updateTxStatusSchema = z.object({
  status: z.nativeEnum(TransactionStatus),
  reference: z.string().trim().max(64).optional(),
  reason: z.string().trim().max(300).optional(),
});

const updateAdminProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  phone: z
    .string()
    .trim()
    .min(9, 'Enter a valid phone number.')
    .max(32)
    .transform(toCanonicalPhone),
  email: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || v === undefined || z.string().email().safeParse(v).success,
      'Enter a valid email address.',
    ),
  profilePicture: z
    .string()
    .trim()
    .max(60000, 'Profile picture payload is too large.')
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) =>
        v === null ||
        v === undefined ||
        /^https?:\/\//i.test(v) ||
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(v),
      'Profile picture must be an image upload or http/https image URL.',
    ),
});

const updateAdminPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(128),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match.',
    path: ['confirmPassword'],
  });

async function resolveCurrentAdminAccount(req: {
  adminId?: string;
  adminPhone?: string;
  adminEmail?: string;
}) {
  if (req.adminId) {
    const byId = await prisma.adminAccount.findUnique({
      where: { id: req.adminId },
    });
    if (byId) return byId;
  }
  if (req.adminPhone) {
    const byPhone = await prisma.adminAccount.findFirst({
      where: { phone: { in: buildPhoneCandidates(req.adminPhone) } },
    });
    if (byPhone) return byPhone;
  }
  if (req.adminEmail) {
    const byEmail = await prisma.adminAccount.findFirst({
      where: {
        OR: [
          { email: req.adminEmail.toLowerCase() },
          { phone: { in: buildPhoneCandidates(req.adminEmail) } },
        ],
      },
    });
    if (byEmail) return byEmail;
  }
  return null;
}

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  phone: z
    .string()
    .trim()
    .min(9, 'Enter a valid phone number.')
    .max(32)
    .transform(toCanonicalPhone),
  email: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || v === undefined || z.string().email().safeParse(v).success,
      'Enter a valid email address.',
    ),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128),
  role: z.nativeEnum(AdminRole),
  profilePicture: z
    .string()
    .trim()
    .max(60000)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) =>
        v === null ||
        v === undefined ||
        /^https?:\/\//i.test(v) ||
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(v),
      'Profile picture must be an image upload or http/https image URL.',
    ),
});

const updateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .min(9)
    .max(32)
    .transform(toCanonicalPhone)
    .optional(),
  email: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || v === undefined || z.string().email().safeParse(v).success,
      'Enter a valid email address.',
    ),
  role: z.nativeEnum(AdminRole).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

const driverDeactivateSchema = z.object({
  isSuspended: z.boolean(),
  reason: z.string().trim().max(300).optional().nullable(),
});

function serializeAdminAccount(account: {
  id: string;
  userType?: UserType;
  fullName: string;
  email: string | null;
  phone: string;
  profilePicture: string | null;
  role: AdminRole;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: account.id,
    userType: account.userType ?? UserType.STAFF,
    fullName: account.fullName,
    email: account.email,
    phone: account.phone,
    profilePicture: account.profilePicture,
    role: 'admin' as const,
    adminRole: account.role,
    staffRole: account.role,
    permissions: getPermissionsForRole(account.role),
    isActive: account.isActive,
    lastLoginAt: account.lastLoginAt?.toISOString() ?? null,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
    addispayMode: env.ADDISPAY_MODE,
    nodeEnv: env.NODE_ENV,
  };
}

adminRouter.post(
  '/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = adminLoginSchema.parse(req.body);
    const phoneCandidates = buildPhoneCandidates(input.phone);

    const account = await prisma.adminAccount.findFirst({
      where: { phone: { in: phoneCandidates } },
    });

    if (!account) {
      const totalAccounts = await prisma.adminAccount.count();
      if (totalAccounts === 0) {
        throw new HttpError(
          401,
          'No Super Admin account found. Provision one via backend script: npm run admin:create-super',
        );
      }
    }

    const passwordValid =
      account && account.isActive
        ? await bcrypt.compare(input.password, account.passwordHash)
        : false;

    if (!account || !passwordValid) {
      recordAuditLog({
        actorType: 'ADMIN',
        actorId: toCanonicalPhone(input.phone),
        action: 'ADMIN_LOGIN_FAILED',
        status: 'FAILURE',
        req,
      });
      throw new HttpError(401, 'Invalid phone number or password.');
    }

    const updated = await prisma.adminAccount.update({
      where: { id: account.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signAdminToken(
      updated.email ?? updated.phone,
      updated.role,
      updated.id,
      updated.phone,
    );
    recordAuditLog({
      actorType: 'ADMIN',
      actorId: updated.phone,
      action: 'ADMIN_LOGIN_SUCCESS',
      status: 'SUCCESS',
      req,
    });
    res.json({
      token,
      admin: serializeAdminAccount(updated),
    });
  }),
);

adminRouter.use(requireAdmin);

adminRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const account = await resolveCurrentAdminAccount(req);
    if (!account) {
      throw new HttpError(404, 'Super Admin account not found.');
    }
    res.json({
      admin: serializeAdminAccount(account),
    });
  }),
);

adminRouter.patch(
  '/me/profile',
  asyncHandler(async (req, res) => {
    const input = updateAdminProfileSchema.parse(req.body);
    const current = await resolveCurrentAdminAccount(req);
    if (!current) {
      throw new HttpError(404, 'Super Admin account not found.');
    }

    if (input.phone !== current.phone) {
      const phoneCollision = await prisma.adminAccount.findFirst({
        where: { phone: { in: buildPhoneCandidates(input.phone) } },
      });
      if (phoneCollision && phoneCollision.id !== current.id) {
        throw new HttpError(409, 'Another account already uses this phone number.');
      }
    }

    if (input.email && input.email !== current.email?.toLowerCase()) {
      const collision = await prisma.adminAccount.findUnique({
        where: { email: input.email },
      });
      if (collision && collision.id !== current.id) {
        throw new HttpError(409, 'Another account already uses this email.');
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextAccount = await tx.adminAccount.update({
        where: { id: current.id },
        data: {
          fullName: input.fullName,
          phone: input.phone,
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.profilePicture !== undefined
            ? { profilePicture: input.profilePicture }
            : {}),
        },
      });

      const diff = diffAuditValues(
        {
          fullName: current.fullName,
          phone: current.phone,
          email: current.email,
          hasProfilePicture: Boolean(current.profilePicture),
        },
        {
          fullName: nextAccount.fullName,
          phone: nextAccount.phone,
          email: nextAccount.email,
          hasProfilePicture: Boolean(nextAccount.profilePicture),
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: nextAccount.phone,
        action: 'SUPER_ADMIN_PROFILE_UPDATED',
        status: 'SUCCESS',
        targetType: 'STAFF',
        targetId: nextAccount.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        details: `Updated profile for ${nextAccount.fullName} (${maskPhone(nextAccount.phone)})`,
        req,
      });

      return nextAccount;
    });

    const token = signAdminToken(
      updated.email ?? updated.phone,
      updated.role,
      updated.id,
      updated.phone,
    );

    res.json({
      token,
      admin: serializeAdminAccount(updated),
    });
  }),
);

adminRouter.patch(
  '/me/password',
  asyncHandler(async (req, res) => {
    const input = updateAdminPasswordSchema.parse(req.body);
    const current = await resolveCurrentAdminAccount(req);
    if (!current) {
      throw new HttpError(404, 'Super Admin account not found.');
    }

    const matches = await bcrypt.compare(
      input.currentPassword,
      current.passwordHash,
    );
    if (!matches) {
      recordAuditLog({
        actorType: 'ADMIN',
        actorId: current.phone,
        action: 'SUPER_ADMIN_PASSWORD_CHANGE_FAILED',
        status: 'FAILURE',
        details: 'Incorrect current password provided',
        req,
      });
      throw new HttpError(400, 'Current password is incorrect.');
    }

    const nextHash = await bcrypt.hash(input.newPassword, 12);
    await prisma.$transaction(async (tx) => {
      await tx.adminAccount.update({
        where: { id: current.id },
        data: { passwordHash: nextHash },
      });

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: current.phone,
        action: 'SUPER_ADMIN_PASSWORD_UPDATED',
        status: 'SUCCESS',
        targetType: 'STAFF',
        targetId: current.id,
        previousValues: null,
        newValues: { passwordChanged: true },
        details: `Password updated for staff ${current.fullName}`,
        req,
      });
    });

    res.json({
      ok: true,
      message: 'Super Admin password updated successfully.',
    });
  }),
);

adminRouter.get(
  '/history/staff',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.SUPER_ADMIN &&
      req.adminRole !== AdminRole.CEO
    ) {
      throw new HttpError(
        403,
        'Only System Admin and CEO can access staff & role history.',
      );
    }

    const result = await getStaffHistory({
      role: req.query.role ? String(req.query.role) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/history/money-settings',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.FINANCE &&
      req.adminRole !== AdminRole.CEO
    ) {
      throw new HttpError(
        403,
        'Only Finance Officer and CEO can access money settings history.',
      );
    }

    const result = await getMoneySettingsHistory({
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/history/system-settings',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.SUPER_ADMIN &&
      req.adminRole !== AdminRole.CEO
    ) {
      throw new HttpError(
        403,
        'Only System Admin and CEO can access system settings history.',
      );
    }

    const result = await getSystemSettingsHistory({
      category: req.query.category ? String(req.query.category) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/history/drivers',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.OPERATIONS &&
      req.adminRole !== AdminRole.CEO
    ) {
      throw new HttpError(
        403,
        'Only Operational Officer and CEO can access driver history.',
      );
    }

    const result = await getDriversHistory({
      driverId: req.query.driverId ? String(req.query.driverId) : undefined,
      eventType: req.query.eventType ? String(req.query.eventType) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/history/routes',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.OPERATIONS &&
      req.adminRole !== AdminRole.CEO
    ) {
      throw new HttpError(
        403,
        'Only Operational Officer and CEO can access routes & fares history.',
      );
    }

    const result = await getRoutesHistory({
      driverId: req.query.driverId ? String(req.query.driverId) : undefined,
      routeId: req.query.routeId ? String(req.query.routeId) : undefined,
      eventType: req.query.eventType ? String(req.query.eventType) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/history/campaigns',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.OPERATIONS &&
      req.adminRole !== AdminRole.CEO
    ) {
      throw new HttpError(
        403,
        'Only Operational Officer and CEO can access campaigns history.',
      );
    }

    const result = await getCampaignsHistory({
      campaignId: req.query.campaignId ? String(req.query.campaignId) : undefined,
      eventType: req.query.eventType ? String(req.query.eventType) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/history/withdrawals',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.FINANCE &&
      req.adminRole !== AdminRole.CEO
    ) {
      throw new HttpError(
        403,
        'Only Finance Officer and CEO can access withdrawals history.',
      );
    }

    const result = await getWithdrawalsHistory({
      driverId: req.query.driverId ? String(req.query.driverId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/history/refunds',
  asyncHandler(async (req, res) => {
    if (
      req.adminRole !== AdminRole.FINANCE &&
      req.adminRole !== AdminRole.CEO &&
      req.adminRole !== AdminRole.OPERATIONS
    ) {
      throw new HttpError(
        403,
        'Only Finance Officer, Operational Officer, and CEO can access refund history.',
      );
    }

    // Operational Officers can only inspect refund requests they submitted themselves.
    const forcedRequestedById =
      req.adminRole === AdminRole.OPERATIONS ? req.adminId : undefined;

    const result = await getRefundsHistory({
      requestedById: forcedRequestedById,
      refundId: req.query.refundId ? String(req.query.refundId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });

    res.json(result);
  }),
);

adminRouter.get(
  '/staff',
  requirePermission('STAFF_MANAGE'),
  asyncHandler(async (_req, res) => {
    const staff = await prisma.adminAccount.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({
      staff: staff.map((s) => serializeAdminAccount(s)),
    });
  }),
);

adminRouter.post(
  '/staff',
  requirePermission('STAFF_MANAGE'),
  asyncHandler(async (req, res) => {
    const input = createStaffSchema.parse(req.body);
    const phoneCollision = await prisma.adminAccount.findFirst({
      where: { phone: { in: buildPhoneCandidates(input.phone) } },
    });
    if (phoneCollision) {
      throw new HttpError(409, 'A staff account already uses this phone number.');
    }
    if (input.email) {
      const emailCollision = await prisma.adminAccount.findUnique({
        where: { email: input.email },
      });
      if (emailCollision) {
        throw new HttpError(409, 'A staff account already uses this email.');
      }
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await prisma.$transaction(async (tx) => {
      const createdAccount = await tx.adminAccount.create({
        data: {
          userType: UserType.STAFF,
          fullName: input.fullName,
          phone: input.phone,
          email: input.email ?? null,
          passwordHash,
          profilePicture: input.profilePicture ?? null,
          role: input.role,
          isActive: true,
        },
      });

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: req.adminPhone ?? req.adminEmail,
        action: 'STAFF_ACCOUNT_CREATED',
        status: 'SUCCESS',
        targetType: 'STAFF',
        targetId: createdAccount.id,
        previousValues: null,
        newValues: {
          fullName: createdAccount.fullName,
          phone: createdAccount.phone,
          email: createdAccount.email,
          role: createdAccount.role,
          permissions: getPermissionsForRole(createdAccount.role),
          isActive: createdAccount.isActive,
        },
        details: `Created ${createdAccount.role} account for ${createdAccount.fullName} (${maskPhone(createdAccount.phone)})`,
        req,
      });

      return createdAccount;
    });

    res.status(201).json({ staff: serializeAdminAccount(created) });
  }),
);

adminRouter.patch(
  '/staff/:id',
  requirePermission('STAFF_MANAGE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = updateStaffSchema.parse(req.body);
    const target = await prisma.adminAccount.findUnique({ where: { id } });
    if (!target) {
      throw new HttpError(404, 'Staff account not found.');
    }

    if (id === req.adminId && input.isActive === false) {
      throw new HttpError(400, 'You cannot deactivate your own account.');
    }
    if (id === req.adminId && input.role && input.role !== AdminRole.SUPER_ADMIN) {
      throw new HttpError(400, 'You cannot remove your own SUPER_ADMIN role.');
    }

    if (
      target.role === AdminRole.SUPER_ADMIN &&
      ((input.role && input.role !== AdminRole.SUPER_ADMIN) || input.isActive === false)
    ) {
      const otherSuperAdmins = await prisma.adminAccount.count({
        where: {
          role: AdminRole.SUPER_ADMIN,
          isActive: true,
          id: { not: target.id },
        },
      });
      if (otherSuperAdmins === 0) {
        throw new HttpError(
          400,
          'At least one active SUPER_ADMIN account must remain.',
        );
      }
    }

    if (input.phone && input.phone !== target.phone) {
      const phoneCollision = await prisma.adminAccount.findFirst({
        where: { phone: { in: buildPhoneCandidates(input.phone) }, id: { not: target.id } },
      });
      if (phoneCollision) {
        throw new HttpError(409, 'Another staff account uses this phone number.');
      }
    }

    if (input.email && input.email !== target.email?.toLowerCase()) {
      const emailCollision = await prisma.adminAccount.findUnique({
        where: { email: input.email },
      });
      if (emailCollision && emailCollision.id !== target.id) {
        throw new HttpError(409, 'Another staff account uses this email.');
      }
    }

    const passwordHash = input.newPassword
      ? await bcrypt.hash(input.newPassword, 12)
      : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const nextStaff = await tx.adminAccount.update({
        where: { id: target.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(passwordHash ? { passwordHash } : {}),
        },
      });

      const prevSnapshot: Record<string, unknown> = {
        fullName: target.fullName,
        phone: target.phone,
        email: target.email,
        role: target.role,
        permissions: getPermissionsForRole(target.role),
        isActive: target.isActive,
      };
      const nextSnapshot: Record<string, unknown> = {
        fullName: nextStaff.fullName,
        phone: nextStaff.phone,
        email: nextStaff.email,
        role: nextStaff.role,
        permissions: getPermissionsForRole(nextStaff.role),
        isActive: nextStaff.isActive,
      };
      if (passwordHash) {
        prevSnapshot.passwordChanged = false;
        nextSnapshot.passwordChanged = true;
      }
      const diff = diffAuditValues(prevSnapshot, nextSnapshot);

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: req.adminPhone ?? req.adminEmail,
        action: 'STAFF_ACCOUNT_UPDATED',
        status: 'SUCCESS',
        targetType: 'STAFF',
        targetId: nextStaff.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        details: `Updated staff ${nextStaff.fullName} (${nextStaff.role}, active=${nextStaff.isActive})`,
        req,
      });

      return nextStaff;
    });

    res.json({ staff: serializeAdminAccount(updated) });
  }),
);

interface PassengerStatsSummary {
  validEntries: number;
  invalidatedEntries: number;
  winnerEntries: number;
  totalEntries: number;
  paidOrdersCount: number;
  refundCount: number;
  lastRideAt: string | null;
}

async function getPassengerStatsMap(
  passengerIds: string[],
): Promise<Map<string, PassengerStatsSummary>> {
  const statsMap = new Map<string, PassengerStatsSummary>();
  if (passengerIds.length === 0) return statsMap;

  for (const id of passengerIds) {
    statsMap.set(id, {
      validEntries: 0,
      invalidatedEntries: 0,
      winnerEntries: 0,
      totalEntries: 0,
      paidOrdersCount: 0,
      refundCount: 0,
      lastRideAt: null,
    });
  }

  const [entryGroups, orderGroups, refundGroups] = await Promise.all([
    prisma.campaignEntry.groupBy({
      by: ['passengerId', 'status'],
      where: {
        passengerId: { in: passengerIds },
        participantType: 'PASSENGER',
      },
      _count: { _all: true },
    }),
    prisma.paymentOrder.groupBy({
      by: ['passengerId'],
      where: {
        passengerId: { in: passengerIds },
        status: { in: ['PAID', 'PARTIALLY_REFUNDED'] },
      },
      _count: { _all: true },
      _max: { paidAt: true },
    }),
    prisma.refundRequest.groupBy({
      by: ['passengerId'],
      where: { passengerId: { in: passengerIds } },
      _count: { _all: true },
    }),
  ]);

  for (const row of entryGroups) {
    if (!row.passengerId) continue;
    const target = statsMap.get(row.passengerId);
    if (!target) continue;
    const count = row._count._all;
    target.totalEntries += count;
    if (row.status === 'VALID') {
      target.validEntries += count;
    } else if (row.status === 'INVALIDATED') {
      target.invalidatedEntries += count;
    } else if (row.status === 'SELECTED' || row.status === 'WINNER_CONFIRMED') {
      target.winnerEntries += count;
      target.validEntries += count;
    }
  }

  for (const row of orderGroups) {
    if (!row.passengerId) continue;
    const target = statsMap.get(row.passengerId);
    if (!target) continue;
    target.paidOrdersCount = row._count._all;
    target.lastRideAt = row._max.paidAt ? row._max.paidAt.toISOString() : null;
  }

  for (const row of refundGroups) {
    if (!row.passengerId) continue;
    const target = statsMap.get(row.passengerId);
    if (!target) continue;
    target.refundCount = row._count._all;
  }

  return statsMap;
}

adminRouter.get(
  '/passengers',
  requirePermission('PASSENGERS_VIEW'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search ?? '').trim();
    const where: Record<string, unknown> = {};
    if (search.length > 0) {
      where.OR = [
        { fullName: { contains: search } },
        { phone: { contains: search } },
      ];
    }

    const [totalCount, passengers, platformTotals, totalValidEntries] =
      await Promise.all([
        prisma.passenger.count({ where }),
        prisma.passenger.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: 150,
          select: {
            id: true,
            fullName: true,
            phone: true,
            totalTrips: true,
            totalSpent: true,
            coinsBalance: true,
            lifetimeCoins: true,
            createdAt: true,
          },
        }),
        prisma.passenger.aggregate({
          where,
          _sum: { totalTrips: true, totalSpent: true },
        }),
        prisma.campaignEntry.count({
          where: {
            participantType: 'PASSENGER',
            status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
          },
        }),
      ]);

    const statsMap = await getPassengerStatsMap(passengers.map((p) => p.id));

    res.json({
      totalCount,
      summary: {
        totalPassengers: totalCount,
        totalPaidTrips: platformTotals._sum.totalTrips ?? 0,
        totalSpent: Number(platformTotals._sum.totalSpent ?? 0),
        totalValidEntries,
      },
      passengers: passengers.map((p) => {
        const stats = statsMap.get(p.id);
        return {
          ...p,
          phone: maskPhoneForRole(p.phone, req.adminRole),
          totalSpent: Number(p.totalSpent),
          createdAt: p.createdAt.toISOString(),
          validEntries: stats?.validEntries ?? 0,
          invalidatedEntries: stats?.invalidatedEntries ?? 0,
          winnerEntries: stats?.winnerEntries ?? 0,
          totalEntries: stats?.totalEntries ?? 0,
          paidOrdersCount: stats?.paidOrdersCount ?? 0,
          refundCount: stats?.refundCount ?? 0,
          lastRideAt: stats?.lastRideAt ?? null,
        };
      }),
    });
  }),
);

adminRouter.get(
  '/passengers/:id',
  requirePermission('PASSENGERS_VIEW'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const passenger = await prisma.passenger.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        phone: true,
        totalTrips: true,
        totalSpent: true,
        coinsBalance: true,
        lifetimeCoins: true,
        createdAt: true,
      },
    });
    if (!passenger) {
      throw new HttpError(404, 'Passenger not found.');
    }

    const [statsMap, recentEntries, recentOrders, refundRequests] =
      await Promise.all([
        getPassengerStatsMap([passenger.id]),
        prisma.campaignEntry.findMany({
          where: {
            passengerId: passenger.id,
            participantType: 'PASSENGER',
          },
          orderBy: { issuedAt: 'desc' },
          take: 50,
          include: {
            campaign: {
              select: { id: true, name: true, code: true, status: true },
            },
          },
        }),
        prisma.paymentOrder.findMany({
          where: { passengerId: passenger.id },
          orderBy: { createdAt: 'desc' },
          take: 30,
          include: {
            driver: {
              select: {
                id: true,
                fullName: true,
                driverCode: true,
                plateNumber: true,
                carModel: true,
              },
            },
            trip: {
              select: {
                id: true,
                route: { select: { fromName: true, toName: true } },
              },
            },
            _count: { select: { campaignEntries: true } },
          },
        }),
        prisma.refundRequest.findMany({
          where: { passengerId: passenger.id },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

    const stats = statsMap.get(passenger.id);

    res.json({
      passenger: {
        ...passenger,
        phone: maskPhoneForRole(passenger.phone, req.adminRole),
        totalSpent: Number(passenger.totalSpent),
        createdAt: passenger.createdAt.toISOString(),
        validEntries: stats?.validEntries ?? 0,
        invalidatedEntries: stats?.invalidatedEntries ?? 0,
        winnerEntries: stats?.winnerEntries ?? 0,
        totalEntries: stats?.totalEntries ?? 0,
        paidOrdersCount: stats?.paidOrdersCount ?? 0,
        refundCount: stats?.refundCount ?? 0,
        lastRideAt: stats?.lastRideAt ?? null,
      },
      recentEntries: recentEntries.map((e) => ({
        id: e.id,
        publicEntryNumber: e.publicEntryNumber,
        campaignId: e.campaignId,
        campaignName: e.campaign.name,
        campaignCode: e.campaign.code,
        campaignStatus: e.campaign.status,
        status: e.status,
        seatNumber: e.seatNumber,
        seatsInPurchase: e.seatsInPurchase,
        paymentReference: e.paymentReference,
        routeReference: e.routeReference,
        vehicleReference: e.vehicleReference,
        issuedAt: e.issuedAt.toISOString(),
        invalidationReason: e.invalidationReason,
        invalidatedAt: e.invalidatedAt ? e.invalidatedAt.toISOString() : null,
      })),
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        merchOrderId: o.merchOrderId,
        amount: Number(o.amount),
        refundedAmount: Number(o.refundedAmount),
        seatNumber: o.seatNumber,
        status: o.status,
        paidAt: o.paidAt ? o.paidAt.toISOString() : null,
        createdAt: o.createdAt.toISOString(),
        driverName: o.driver.fullName,
        driverCode: o.driver.driverCode,
        plateNumber: o.driver.plateNumber,
        carModel: o.driver.carModel,
        routeName: o.trip.route
          ? `${o.trip.route.fromName} → ${o.trip.route.toName}`
          : null,
        entriesCount: o._count.campaignEntries,
      })),
      refundRequests: refundRequests.map((r) => ({
        id: r.id,
        merchOrderId: r.merchOrderId,
        grossAmount: Number(r.grossAmount),
        status: r.status,
        reason: r.reason,
        transferReference: r.transferReference,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  }),
);

adminRouter.get(
  '/overview',
  requirePermission('DASHBOARD_VIEW'),
  asyncHandler(async (req, res) => {
    const canViewFinance = hasPermission(
      req.adminRole,
      'FINANCIAL_SUMMARY_VIEW',
    );
    const canViewAudit = hasPermission(req.adminRole, 'AUDIT_LOGS_VIEW');
    const canVerifyDrivers = hasPermission(req.adminRole, 'DRIVERS_VERIFY');
    const canManageSystem = hasPermission(req.adminRole, 'SETTINGS_MANAGE');
    const canSeeSystemSnapshot = canManageSystem || req.adminRole === 'CEO';
    const canSeeStaffBreakdown = canViewAudit || req.adminRole === 'CEO';
    const addisOffsetMs = 3 * 60 * 60 * 1000;
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalDrivers,
      verifiedDrivers,
      suspendedDrivers,
      activeTrips,
      totalTrips,
      totalRoutes,
      totalPassengers,
      totalTransactions,
      pendingWithdrawals,
      pendingWithdrawalAgg,
      pendingRefundCount,
      approvedRefundCount,
      completedRefundCount,
      pendingCampaignApprovals,
      activeCampaignCount,
      draftCampaignCount,
      closedCampaignCount,
      totalValidCampaignEntries,
      activeBannersCount,
      activeStaffCount,
      totalStaffCount,
      fareAgg,
      legacyGrossAgg,
      withdrawalAgg,
      balanceAgg,
      recentTx,
      weekFares,
      commissionConfig,
      campaignsList,
      recentRefunds,
      recentAuditLogs,
      pendingVerificationDrivers,
      pendingWithdrawalRows,
      staffRoleGroups,
      auditEvents24h,
      auditFailures24h,
      systemSettingRow,
      systemStatusSnapshot,
    ] = await Promise.all([
      prisma.driver.count(),
      prisma.driver.count({ where: { isVerified: true } }),
      prisma.driver.count({ where: { isSuspended: true } }),
      prisma.trip.count({ where: { status: 'ACTIVE' } }),
      prisma.trip.count(),
      prisma.route.count(),
      prisma.passenger.count(),
      prisma.transaction.count({
        where: canViewFinance ? undefined : { type: 'FARE' },
      }),
      canViewFinance
        ? prisma.transaction.count({
          where: {
            type: 'WITHDRAWAL',
            status: { in: ['PENDING', 'PROCESSING'] },
          },
        })
        : Promise.resolve(0),
      canViewFinance
        ? prisma.transaction.aggregate({
          where: {
            type: 'WITHDRAWAL',
            status: { in: ['PENDING', 'PROCESSING'] },
          },
          _sum: { amount: true },
        })
        : Promise.resolve(null),
      prisma.refundRequest.count({ where: { status: 'PENDING' } }),
      prisma.refundRequest.count({ where: { status: 'APPROVED' } }),
      prisma.refundRequest.count({ where: { status: 'COMPLETED' } }),
      prisma.campaign.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.campaign.count({ where: { status: 'ACTIVE' } }),
      prisma.campaign.count({ where: { status: 'DRAFT' } }),
      prisma.campaign.count({
        where: { status: { in: ['CLOSED', 'DRAW_COMPLETED', 'COMPLETED'] } },
      }),
      prisma.campaignEntry.count({ where: { status: 'VALID' } }),
      prisma.campaignBanner.count({ where: { isActive: true } }),
      prisma.adminAccount.count({ where: { isActive: true } }),
      prisma.adminAccount.count(),
      canViewFinance
        ? prisma.transaction.aggregate({
          where: { type: 'FARE', status: 'COMPLETED' },
          _sum: {
            amount: true,
            grossAmount: true,
            commissionAmount: true,
            addispayShareAmount: true,
            tarifpayShareAmount: true,
          },
        })
        : Promise.resolve(null),
      canViewFinance
        ? prisma.transaction.aggregate({
          where: { type: 'FARE', status: 'COMPLETED', grossAmount: null },
          _sum: { amount: true },
        })
        : Promise.resolve(null),
      canViewFinance
        ? prisma.transaction.aggregate({
          where: { type: 'WITHDRAWAL', status: 'COMPLETED' },
          _sum: { amount: true },
        })
        : Promise.resolve(null),
      canViewFinance
        ? prisma.driver.aggregate({
          _sum: { balance: true },
        })
        : Promise.resolve(null),
      prisma.transaction.findMany({
        where: canViewFinance ? undefined : { type: 'FARE' },
        orderBy: { createdAt: 'desc' },
        take: 10,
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
      }),
      prisma.transaction.findMany({
        where: {
          type: 'FARE',
          status: 'COMPLETED',
          createdAt: { gte: sevenDaysAgo },
        },
        select: { amount: true, grossAmount: true, createdAt: true },
      }),
      getCommissionConfigRecord(),
      prisma.campaign.findMany({
        where: {
          status: { in: ['ACTIVE', 'PENDING_APPROVAL', 'SCHEDULED'] },
        },
        orderBy: [{ status: 'asc' }, { endDate: 'asc' }],
        take: 6,
        include: {
          prizes: {
            select: { participantType: true, prizeName: true },
          },
          _count: {
            select: { entries: true },
          },
        },
      }),
      prisma.refundRequest.findMany({
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          driver: {
            select: { fullName: true, driverCode: true, plateNumber: true },
          },
          requestedBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
      }),
      canViewAudit
        ? prisma.auditLog.findMany({
          where:
            req.adminRole === AdminRole.SUPER_ADMIN
              ? NON_MONEY_AUDIT_WHERE
              : undefined,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 6,
        })
        : Promise.resolve([]),
      canVerifyDrivers
        ? prisma.driver.findMany({
          where: { isVerified: false, isSuspended: false },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            fullName: true,
            driverCode: true,
            carModel: true,
            plateNumber: true,
            createdAt: true,
          },
        })
        : Promise.resolve([]),
      canViewFinance
        ? prisma.transaction.findMany({
          where: {
            type: 'WITHDRAWAL',
            status: { in: ['PENDING', 'PROCESSING'] },
          },
          orderBy: { createdAt: 'asc' },
          take: 5,
          include: {
            driver: {
              select: {
                fullName: true,
                driverCode: true,
                plateNumber: true,
              },
            },
          },
        })
        : Promise.resolve([]),
      canSeeStaffBreakdown
        ? prisma.adminAccount.groupBy({
          by: ['role'],
          where: { isActive: true },
          _count: { id: true },
        })
        : Promise.resolve([]),
      canViewAudit
        ? prisma.auditLog.count({
          where: { createdAt: { gte: oneDayAgo } },
        })
        : Promise.resolve(0),
      canViewAudit
        ? prisma.auditLog.count({
          where: {
            status: { not: 'SUCCESS' },
            createdAt: { gte: oneDayAgo },
          },
        })
        : Promise.resolve(0),
      canSeeSystemSnapshot
        ? prisma.systemSetting.findUnique({ where: { id: 'default' } })
        : Promise.resolve(null),
      canSeeSystemSnapshot
        ? buildSystemStatusSnapshot()
        : Promise.resolve(null),
    ]);

    const dayBuckets = new Map<string, { date: string; amount: number; count: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() + addisOffsetMs - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dayBuckets.set(key, { date: key, amount: 0, count: 0 });
    }
    for (const tx of weekFares) {
      const d = new Date(tx.createdAt.getTime() + addisOffsetMs);
      const key = d.toISOString().slice(0, 10);
      const bucket = dayBuckets.get(key);
      if (bucket) {
        if (canViewFinance) {
          bucket.amount += Number(tx.grossAmount ?? tx.amount);
        }
        bucket.count += 1;
      }
    }

    const grossVolume = canViewFinance
      ? Number(
        (
          Number(fareAgg?._sum.grossAmount ?? 0) +
          Number(legacyGrossAgg?._sum.amount ?? 0)
        ).toFixed(2),
      )
      : undefined;
    const driverNetVolume = canViewFinance
      ? Number(fareAgg?._sum.amount ?? 0)
      : undefined;
    const totalCommission = canViewFinance
      ? Number(fareAgg?._sum.commissionAmount ?? 0)
      : undefined;
    const addispayShareTotal = canViewFinance
      ? Number(fareAgg?._sum.addispayShareAmount ?? 0)
      : undefined;
    const tarifpayShareTotal = canViewFinance
      ? Number(fareAgg?._sum.tarifpayShareAmount ?? 0)
      : undefined;
    const pendingRefundRequests = pendingRefundCount + approvedRefundCount;
    const serializedSystemSettings = canSeeSystemSnapshot
      ? serializeSystemSettings(systemSettingRow)
      : null;

    res.json({
      stats: {
        totalDrivers,
        verifiedDrivers,
        pendingDrivers: Math.max(0, totalDrivers - verifiedDrivers),
        suspendedDrivers,
        activeTrips,
        totalTrips,
        totalRoutes,
        totalPassengers,
        totalTransactions,
        pendingWithdrawals,
        pendingRefundRequests,
        pendingCampaignApprovals,
        activeBannersCount,
        activeStaffCount,
        ...(canViewAudit ? { auditEvents24h, auditFailures24h } : {}),
        ...(canViewFinance
          ? {
            grossVolume,
            driverNetVolume,
            totalCommission,
            addispayShareTotal,
            tarifpayShareTotal,
            commissionConfigured: Boolean(commissionConfig?.isConfigured),
            totalWithdrawn: Number(withdrawalAgg?._sum.amount ?? 0),
            pendingWithdrawalAmount: Number(
              pendingWithdrawalAgg?._sum.amount ?? 0,
            ),
            totalDriverBalances: Number(balanceAgg?._sum.balance ?? 0),
          }
          : {}),
      },
      reports: {
        fleet: {
          totalDrivers,
          verifiedDrivers,
          pendingDrivers: Math.max(0, totalDrivers - verifiedDrivers),
          suspendedDrivers,
          activeTrips,
          totalTrips,
          totalRoutes,
          totalPassengers,
          ...(canVerifyDrivers
            ? {
              pendingVerificationQueue: pendingVerificationDrivers.map((d) => ({
                id: d.id,
                fullName: d.fullName,
                driverCode: d.driverCode,
                carModel: d.carModel,
                plateNumber: d.plateNumber,
                createdAt: d.createdAt.toISOString(),
              })),
            }
            : {}),
        },
        ...(canViewFinance
          ? {
            finance: {
              commissionConfigured: Boolean(commissionConfig?.isConfigured),
              commissionPercent: commissionConfig
                ? Number(commissionConfig.commissionPercent)
                : 0,
              withdrawalsEnabled: Boolean(commissionConfig?.withdrawalsEnabled),
              minWithdrawalBirr: commissionConfig
                ? Number(commissionConfig.minWithdrawalBirr)
                : 0,
              maxWithdrawalBirr: commissionConfig
                ? Number(commissionConfig.maxWithdrawalBirr)
                : 0,
              dailyWithdrawalLimitBirr: commissionConfig
                ? Number(commissionConfig.dailyWithdrawalLimitBirr)
                : 0,
              pendingWithdrawalItems: pendingWithdrawalRows.map((w) => ({
                id: w.id,
                amount: Number(w.amount),
                status: w.status,
                driverName: w.driver?.fullName ?? 'Driver',
                driverCode: w.driver?.driverCode ?? '',
                plateNumber: w.driver?.plateNumber ?? '',
                createdAt: w.createdAt.toISOString(),
              })),
            },
          }
          : {}),
        campaigns: {
          activeCount: activeCampaignCount,
          draftCount: draftCampaignCount,
          pendingApprovalCount: pendingCampaignApprovals,
          closedCount: closedCampaignCount,
          totalValidEntries: totalValidCampaignEntries,
          activeBannersCount,
          items: campaignsList.map((c) => ({
            id: c.id,
            name: c.name,
            code: c.code,
            status: c.status,
            startDate: c.startDate.toISOString(),
            endDate: c.endDate.toISOString(),
            entriesCount: c._count.entries,
            passengerPrize:
              c.prizes.find((p) => p.participantType === 'PASSENGER')
                ?.prizeName ?? null,
            driverPrize:
              c.prizes.find((p) => p.participantType === 'DRIVER')?.prizeName ??
              null,
          })),
        },
        refunds: {
          pendingCount: pendingRefundCount,
          approvedCount: approvedRefundCount,
          completedCount: completedRefundCount,
          recentItems: recentRefunds.map((r) => ({
            id: r.id,
            merchOrderId: r.merchOrderId,
            grossAmount: Number(r.grossAmount),
            ...(canViewFinance
              ? {
                driverNetReversal: Number(r.driverNetReversal),
                commissionReversal: Number(r.commissionReversal),
                driverBalanceShortfall: Number(r.driverBalanceShortfall),
              }
              : {}),
            reason: r.reason,
            status: r.status,
            requestedById: r.requestedById,
            requestedByName: r.requestedBy.fullName,
            driverName: r.driver.fullName,
            driverCode: r.driver.driverCode,
            createdAt: r.createdAt.toISOString(),
          })),
        },
        ...(canViewAudit
          ? {
            governance: {
              activeStaffCount,
              totalStaffCount,
              auditEvents24h,
              auditFailures24h,
              staffByRole: staffRoleGroups.map((g) => ({
                role: g.role,
                count: g._count.id,
              })),
              recentAuditLogs: recentAuditLogs.map((log) => ({
                id: log.id,
                actorType: log.actorType,
                actorId: log.actorId,
                action: log.action,
                status: log.status,
                details: log.details,
                createdAt: log.createdAt.toISOString(),
              })),
            },
          }
          : {}),
        ...(serializedSystemSettings && systemStatusSnapshot
          ? {
            system: {
              maintenanceMode: serializedSystemSettings.maintenanceMode,
              requireMfaForStaff: serializedSystemSettings.requireMfaForStaff,
              addispayMode: systemStatusSnapshot.integrations.addispayMode,
              addispayConfigured:
                systemStatusSnapshot.integrations.addispayConfigured,
              smsConfigured: systemStatusSnapshot.notifications.smsConfigured,
              dbHealthy: systemStatusSnapshot.health.dbHealthy,
              failedWebhooksLast24h:
                systemStatusSnapshot.health.failedWebhooksLast24h,
            },
          }
          : {}),
      },
      dailyRevenue: Array.from(dayBuckets.values()),
      recentTransactions: recentTx.map((tx) => {
        const serialized = serializeTransaction(tx);
        return {
          ...serialized,
          ...(!canViewFinance
            ? {
              amount: serialized.grossAmount ?? serialized.amount,
              commissionAmount: undefined,
              addispayShareAmount: undefined,
              tarifpayShareAmount: undefined,
              commissionPercentApplied: undefined,
              addispaySharePercentApplied: undefined,
              tarifpaySharePercentApplied: undefined,
            }
            : {}),
          driver: tx.driver
            ? {
              ...tx.driver,
              phone: maskPhoneForRole(tx.driver.phone, req.adminRole) ?? '',
            }
            : null,
        };
      }),
    });
  }),
);

adminRouter.get(
  '/drivers',
  requirePermission('DRIVERS_VIEW'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search ?? '').trim();
    const verified = String(req.query.verified ?? 'all');
    const vehicle = String(req.query.vehicle ?? 'all').trim();

    const where: Record<string, unknown> = {};
    if (verified === 'true') where.isVerified = true;
    if (verified === 'false') where.isVerified = false;
    if (vehicle && vehicle !== 'all') {
      where.carModel = vehicle;
    }
    if (search.length > 0) {
      where.OR = [
        { fullName: { contains: search } },
        { phone: { contains: search } },
        { driverCode: { contains: search } },
        { plateNumber: { contains: search } },
        { carModel: { contains: search } },
      ];
    }

    const addisOffsetMs = 3 * 60 * 60 * 1000;
    const addisNow = new Date(Date.now() + addisOffsetMs);
    const todayStart = new Date(
      Date.UTC(
        addisNow.getUTCFullYear(),
        addisNow.getUTCMonth(),
        addisNow.getUTCDate(),
      ) - addisOffsetMs,
    );
    const monthStart = new Date(
      Date.UTC(addisNow.getUTCFullYear(), addisNow.getUTCMonth(), 1) -
      addisOffsetMs,
    );

    const [
      drivers,
      totalDriversCount,
      verifiedDriversCount,
      activeTripsToday,
      monthlyFareAgg,
    ] = await Promise.all([
      prisma.driver.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { routes: true, trips: true, transactions: true },
          },
        },
      }),
      prisma.driver.count(),
      prisma.driver.count({ where: { isVerified: true } }),
      prisma.trip.findMany({
        where: {
          OR: [{ status: 'ACTIVE' }, { startedAt: { gte: todayStart } }],
        },
        select: { driverId: true },
        distinct: ['driverId'],
      }),
      prisma.transaction.aggregate({
        where: {
          type: 'FARE',
          status: 'COMPLETED',
          createdAt: { gte: monthStart },
        },
        _sum: { amount: true },
      }),
    ]);

    res.json({
      summary: {
        totalDrivers: totalDriversCount,
        verifiedDrivers: verifiedDriversCount,
        activeToday: activeTripsToday.length,
        monthlyEarnings: Number(monthlyFareAgg._sum.amount ?? 0),
      },
      drivers: drivers.map((d) => ({
        ...serializeDriver(d),
        phone: maskPhoneForRole(d.phone, req.adminRole) ?? '',
        counts: d._count,
      })),
    });
  }),
);

adminRouter.get(
  '/drivers/:id',
  requirePermission('DRIVERS_VIEW'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const rangeParam = String(req.query.range ?? 'daily').toLowerCase();
    const range =
      rangeParam === 'weekly' ||
        rangeParam === 'monthly' ||
        rangeParam === 'custom'
        ? rangeParam
        : 'daily';

    const addisOffsetMs = 3 * 60 * 60 * 1000;
    const now = new Date();
    const addisNow = new Date(now.getTime() + addisOffsetMs);
    const todayMidnightUtc = Date.UTC(
      addisNow.getUTCFullYear(),
      addisNow.getUTCMonth(),
      addisNow.getUTCDate(),
    );

    let windowStart: Date;
    let windowEnd: Date = new Date(todayMidnightUtc + 24 * 60 * 60 * 1000 - addisOffsetMs);

    if (range === 'custom') {
      const fromStr = String(req.query.from ?? '').trim();
      const toStr = String(req.query.to ?? '').trim();
      const parsedFrom = fromStr ? new Date(`${fromStr}T00:00:00+03:00`) : null;
      const parsedTo = toStr ? new Date(`${toStr}T23:59:59.999+03:00`) : null;
      windowStart =
        parsedFrom && !Number.isNaN(parsedFrom.getTime())
          ? parsedFrom
          : new Date(todayMidnightUtc - 13 * 24 * 60 * 60 * 1000 - addisOffsetMs);
      windowEnd =
        parsedTo && !Number.isNaN(parsedTo.getTime())
          ? parsedTo
          : new Date(todayMidnightUtc + 24 * 60 * 60 * 1000 - addisOffsetMs);
      if (windowEnd < windowStart) {
        windowEnd = new Date(windowStart.getTime() + 24 * 60 * 60 * 1000);
      }
    } else if (range === 'weekly') {
      // Last 8 weeks
      windowStart = new Date(todayMidnightUtc - 55 * 24 * 60 * 60 * 1000 - addisOffsetMs);
    } else if (range === 'monthly') {
      // Last 6 months starting 1st of month
      const startMonthUtc = Date.UTC(
        addisNow.getUTCFullYear(),
        addisNow.getUTCMonth() - 5,
        1,
      );
      windowStart = new Date(startMonthUtc - addisOffsetMs);
    } else {
      // Daily: last 7 days
      windowStart = new Date(todayMidnightUtc - 6 * 24 * 60 * 60 * 1000 - addisOffsetMs);
    }

    const driver = await prisma.driver.findUnique({
      where: { id },
      include: {
        routes: { include: { stops: true }, orderBy: { createdAt: 'asc' } },
      },
    });

    if (!driver) {
      throw new HttpError(404, 'Driver not found');
    }

    const [tripsInWindow, transactionsInWindow] = await Promise.all([
      prisma.trip.findMany({
        where: {
          driverId: id,
          startedAt: { gte: windowStart, lte: windowEnd },
        },
        include: {
          route: {
            select: { id: true, fromName: true, toName: true, fare: true },
          },
        },
        orderBy: { startedAt: 'desc' },
        take: 250,
      }),
      prisma.transaction.findMany({
        where: {
          driverId: id,
          createdAt: { gte: windowStart, lte: windowEnd },
        },
        orderBy: { createdAt: 'desc' },
        take: 250,
      }),
    ]);

    const formatDayKey = (d: Date) =>
      new Date(d.getTime() + addisOffsetMs).toISOString().slice(0, 10);

    const bucketMap = new Map<
      string,
      { key: string; label: string; trips: number; income: number }
    >();

    if (range === 'daily' || range === 'custom') {
      const startAddis = new Date(windowStart.getTime() + addisOffsetMs);
      const endAddis = new Date(windowEnd.getTime() + addisOffsetMs);
      const cursor = new Date(
        Date.UTC(
          startAddis.getUTCFullYear(),
          startAddis.getUTCMonth(),
          startAddis.getUTCDate(),
        ),
      );
      const endDay = Date.UTC(
        endAddis.getUTCFullYear(),
        endAddis.getUTCMonth(),
        endAddis.getUTCDate(),
      );
      const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      let safety = 0;
      while (cursor.getTime() <= endDay && safety < 62) {
        const key = cursor.toISOString().slice(0, 10);
        const label =
          range === 'daily'
            ? weekdays[cursor.getUTCDay()]
            : key.slice(5);
        bucketMap.set(key, { key, label, trips: 0, income: 0 });
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        safety++;
      }
    } else if (range === 'weekly') {
      for (let i = 7; i >= 0; i--) {
        const wkStartUtc = todayMidnightUtc - (i * 7 + 6) * 24 * 60 * 60 * 1000;
        const wkDate = new Date(wkStartUtc);
        const key = wkDate.toISOString().slice(0, 10);
        bucketMap.set(key, {
          key,
          label: `Wk ${8 - i}`,
          trips: 0,
          income: 0,
        });
      }
    } else {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(
          Date.UTC(addisNow.getUTCFullYear(), addisNow.getUTCMonth() - i, 1),
        );
        const key = d.toISOString().slice(0, 7);
        bucketMap.set(key, {
          key,
          label: months[d.getUTCMonth()],
          trips: 0,
          income: 0,
        });
      }
    }

    const resolveBucketKey = (dt: Date): string | null => {
      const addisDt = new Date(dt.getTime() + addisOffsetMs);
      if (range === 'monthly') {
        return addisDt.toISOString().slice(0, 7);
      }
      if (range === 'weekly') {
        const dayUtc = Date.UTC(
          addisDt.getUTCFullYear(),
          addisDt.getUTCMonth(),
          addisDt.getUTCDate(),
        );
        const keys = Array.from(bucketMap.keys()).sort();
        for (let i = keys.length - 1; i >= 0; i--) {
          if (dayUtc >= new Date(`${keys[i]}T00:00:00Z`).getTime()) {
            return keys[i];
          }
        }
        return keys[0] ?? null;
      }
      return formatDayKey(dt);
    };

    const routeUsage = new Map<
      string,
      { routeId: string | null; label: string; tripsCount: number; income: number }
    >();

    let totalPassengers = 0;
    for (const trip of tripsInWindow) {
      totalPassengers += trip.ridersCount;
      const bKey = resolveBucketKey(trip.startedAt);
      if (bKey && bucketMap.has(bKey)) {
        bucketMap.get(bKey)!.trips += 1;
      }
      const routeLabel = trip.route
        ? `${trip.route.fromName} – ${trip.route.toName}`
        : 'Unassigned Route';
      const rKey = trip.route?.id ?? 'unassigned';
      const curr = routeUsage.get(rKey) ?? {
        routeId: trip.route?.id ?? null,
        label: routeLabel,
        tripsCount: 0,
        income: 0,
      };
      curr.tripsCount += 1;
      curr.income += Number(trip.totalPaid);
      routeUsage.set(rKey, curr);
    }

    let totalFareIncome = 0;
    for (const tx of transactionsInWindow) {
      if (tx.type === 'FARE' && tx.status === 'COMPLETED') {
        const amt = Number(tx.amount);
        totalFareIncome += amt;
        const bKey = resolveBucketKey(tx.createdAt);
        if (bKey && bucketMap.has(bKey)) {
          bucketMap.get(bKey)!.income += amt;
        }
      }
    }

    const totalTripsInWindow = tripsInWindow.length;
    const topRoutes = Array.from(routeUsage.values())
      .sort((a, b) => b.tripsCount - a.tripsCount || b.income - a.income)
      .slice(0, 5)
      .map((r) => ({
        ...r,
        sharePercent:
          totalTripsInWindow > 0
            ? Math.round((r.tripsCount / totalTripsInWindow) * 100)
            : 0,
      }));

    res.json({
      range,
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
      driver: {
        ...serializeDriver(driver),
        phone: maskPhoneForRole(driver.phone, req.adminRole) ?? '',
      },
      periodSummary: {
        totalTrips: totalTripsInWindow,
        totalPassengers,
        totalIncome: totalFareIncome,
        routesCovered: Math.max(
          routeUsage.size,
          driver.routes.length,
        ),
      },
      trendSeries: Array.from(bucketMap.values()),
      topRoutes,
      routes: driver.routes.map(serializeRoute),
      trips: tripsInWindow.map((t) => ({
        ...serializeTrip(t),
        route: t.route
          ? {
            id: t.route.id,
            fromName: t.route.fromName,
            toName: t.route.toName,
            fare: Number(t.route.fare),
          }
          : null,
      })),
      transactions: transactionsInWindow.map(serializeTransaction),
    });
  }),
);

adminRouter.patch(
  '/drivers/:id',
  requirePermission('DRIVERS_VERIFY'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = updateDriverAdminSchema.parse(req.body);
    const existing = await prisma.driver.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Driver not found');
    }

    const updated = await prisma.driver.update({
      where: { id },
      data: input,
    });

    const diff = diffAuditValues(
      {
        fullName: existing.fullName,
        carModel: existing.carModel,
        seatCount: existing.seatCount,
        plateNumber: existing.plateNumber,
        isVerified: existing.isVerified,
        agentCode: existing.agentCode,
      },
      {
        fullName: updated.fullName,
        carModel: updated.carModel,
        seatCount: updated.seatCount,
        plateNumber: updated.plateNumber,
        isVerified: updated.isVerified,
        agentCode: updated.agentCode,
      },
    );

    const verificationAction =
      !existing.isVerified && updated.isVerified
        ? 'DRIVER_VERIFIED'
        : existing.isVerified && !updated.isVerified
          ? 'DRIVER_UNVERIFIED'
          : 'DRIVER_UPDATED';

    recordAuditLog({
      actorType: 'ADMIN',
      actorId: req.adminPhone ?? req.adminEmail,
      action: verificationAction,
      status: 'SUCCESS',
      targetType: 'DRIVER',
      targetId: updated.id,
      previousValues: diff.previousValues,
      newValues: diff.newValues,
      details: `Updated driver ${updated.driverCode} (verified=${updated.isVerified})`,
      req,
    });

    if (input.isVerified === true && !existing.isVerified) {
      const boot = await buildDriverBootstrap(id);
      res.json({ driver: boot.driver });
      return;
    }

    res.json({ driver: serializeDriver(updated) });
  }),
);

adminRouter.patch(
  '/drivers/:id/status',
  requirePermission('DRIVERS_VERIFY'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = driverDeactivateSchema.parse(req.body);
    const existing = await prisma.driver.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Driver not found');
    }

    const updated = await prisma.driver.update({
      where: { id },
      data: {
        isSuspended: input.isSuspended,
        suspendedReason: input.isSuspended
          ? input.reason?.trim() || 'Deactivated by staff'
          : null,
        suspendedAt: input.isSuspended ? new Date() : null,
        ...(input.isSuspended ? { isVerified: false } : {}),
      },
    });

    const diff = diffAuditValues(
      {
        isSuspended: existing.isSuspended,
        isVerified: existing.isVerified,
        suspendedReason: existing.suspendedReason,
      },
      {
        isSuspended: updated.isSuspended,
        isVerified: updated.isVerified,
        suspendedReason: updated.suspendedReason,
      },
    );

    recordAuditLog({
      actorType: 'ADMIN',
      actorId: req.adminPhone ?? req.adminEmail,
      action: input.isSuspended ? 'DRIVER_DEACTIVATED' : 'DRIVER_REACTIVATED',
      status: 'SUCCESS',
      targetType: 'DRIVER',
      targetId: updated.id,
      previousValues: diff.previousValues,
      newValues: diff.newValues,
      details: `Driver ${updated.driverCode}${input.reason ? `: ${input.reason}` : ''}`,
      req,
    });

    res.json({ driver: serializeDriver(updated) });
  }),
);

adminRouter.get(
  '/trips',
  requirePermission('DRIVERS_VIEW'),
  asyncHandler(async (req, res) => {
    const status = String(req.query.status ?? 'ALL');
    const where: Record<string, unknown> = {};
    if (status === 'ACTIVE' || status === 'FINISHED') {
      where.status = status;
    }

    const trips = await prisma.trip.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      take: 100,
      include: {
        driver: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            driverCode: true,
            carModel: true,
            plateNumber: true,
          },
        },
        route: {
          select: { id: true, fromName: true, toName: true, fare: true },
        },
      },
    });

    res.json({
      trips: trips.map((t) => ({
        ...serializeTrip(t),
        seats: parseSeatsJson(t.seatsJson, t.seatCount),
        driver: t.driver
          ? {
            ...t.driver,
            phone: maskPhoneForRole(t.driver.phone, req.adminRole) ?? '',
          }
          : null,
        route: t.route
          ? { ...t.route, fare: Number(t.route.fare) }
          : null,
      })),
    });
  }),
);

adminRouter.post(
  '/trips/:id/finish',
  requirePermission('DRIVERS_VERIFY'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.trip.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Trip not found');
    }
    if (existing.status === 'FINISHED') {
      res.json({ trip: serializeTrip(existing) });
      return;
    }

    const [updatedTrip] = await prisma.$transaction([
      prisma.trip.update({
        where: { id },
        data: { status: 'FINISHED', finishedAt: new Date() },
      }),
      prisma.driver.update({
        where: { id: existing.driverId },
        data: { totalTrips: { increment: 1 } },
      }),
    ]);

    res.json({ trip: serializeTrip(updatedTrip) });
  }),
);

adminRouter.get(
  '/transactions',
  requirePermission('TRANSACTIONS_VIEW'),
  asyncHandler(async (req, res) => {
    const type = String(req.query.type ?? 'ALL');
    const status = String(req.query.status ?? 'ALL');
    const search = String(req.query.search ?? '').trim();

    if (
      type === 'WITHDRAWAL' &&
      !hasPermission(req.adminRole, 'WITHDRAWALS_RECONCILE')
    ) {
      throw new HttpError(403, 'You do not have permission to view withdrawals.');
    }

    const where: Record<string, unknown> = {};
    if (
      type === 'FARE' ||
      type === 'WITHDRAWAL' ||
      type === TransactionType.REFUND
    ) {
      where.type = type;
    } else if (!hasPermission(req.adminRole, 'WITHDRAWALS_RECONCILE')) {
      where.type = { in: ['FARE', TransactionType.REFUND] };
    }
    if (
      status === 'PENDING' ||
      status === 'PROCESSING' ||
      status === 'COMPLETED' ||
      status === 'FAILED'
    ) {
      where.status = status;
    }
    if (search.length > 0) {
      where.driver = {
        OR: [
          { fullName: { contains: search } },
          { phone: { contains: search } },
          { driverCode: { contains: search } },
          { plateNumber: { contains: search } },
        ],
      };
    }

    const canViewFinance = hasPermission(
      req.adminRole,
      'FINANCIAL_SUMMARY_VIEW',
    );

    const [transactions, fareAgg, legacyGrossAgg, commissionConfig] =
      await Promise.all([
        prisma.transaction.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: 150,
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
        }),
        canViewFinance
          ? prisma.transaction.aggregate({
            where: {
              ...where,
              type: 'FARE',
              status: 'COMPLETED',
            },
            _sum: {
              amount: true,
              grossAmount: true,
              commissionAmount: true,
              addispayShareAmount: true,
              tarifpayShareAmount: true,
            },
          })
          : Promise.resolve(null),
        canViewFinance
          ? prisma.transaction.aggregate({
            where: {
              ...where,
              type: 'FARE',
              status: 'COMPLETED',
              grossAmount: null,
            },
            _sum: { amount: true },
          })
          : Promise.resolve(null),
        canViewFinance ? getCommissionConfigRecord() : Promise.resolve(null),
      ]);

    const grossTotal = canViewFinance
      ? Number(
        (
          Number(fareAgg?._sum.grossAmount ?? 0) +
          Number(legacyGrossAgg?._sum.amount ?? 0)
        ).toFixed(2),
      )
      : 0;

    res.json({
      ...(canViewFinance
        ? {
          commissionSummary: {
            commissionConfigured: Boolean(commissionConfig?.isConfigured),
            grossTotal,
            driverNetTotal: Number(fareAgg?._sum.amount ?? 0),
            commissionTotal: Number(fareAgg?._sum.commissionAmount ?? 0),
            addispayShareTotal: Number(fareAgg?._sum.addispayShareAmount ?? 0),
            tarifpayShareTotal: Number(fareAgg?._sum.tarifpayShareAmount ?? 0),
          },
        }
        : {}),
      transactions: transactions.map((tx) => {
        const serialized = serializeTransaction(tx);
        return {
          ...serialized,
          ...(!canViewFinance
            ? {
              amount: serialized.grossAmount ?? serialized.amount,
              commissionAmount: undefined,
              addispayShareAmount: undefined,
              tarifpayShareAmount: undefined,
              commissionPercentApplied: undefined,
              addispaySharePercentApplied: undefined,
              tarifpaySharePercentApplied: undefined,
            }
            : {}),
          driver: tx.driver
            ? {
              ...tx.driver,
              phone: maskPhoneForRole(tx.driver.phone, req.adminRole) ?? '',
            }
            : null,
        };
      }),
    });
  }),
);

adminRouter.patch(
  '/transactions/:id/status',
  requirePermission('WITHDRAWALS_RECONCILE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { status, reference, reason } = updateTxStatusSchema.parse(req.body);

    const updated = await transitionWithdrawalStatus({
      transactionId: id,
      status,
      reference,
      reason,
      adminActor: req.adminPhone ?? req.adminEmail ?? 'STAFF',
      req,
    });

    res.json({
      transaction: {
        ...serializeTransaction(updated),
        driver: updated.driver
          ? {
            ...updated.driver,
            phone: maskPhoneForRole(updated.driver.phone, req.adminRole) ?? '',
          }
          : null,
      },
    });
  }),
);

adminRouter.get(
  '/routes',
  requirePermission('DRIVERS_VIEW'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search ?? '').trim();
    const where: Record<string, unknown> = {};
    if (search.length > 0) {
      where.OR = [
        { fromName: { contains: search } },
        { toName: { contains: search } },
        {
          driver: {
            OR: [
              { fullName: { contains: search } },
              { plateNumber: { contains: search } },
              { driverCode: { contains: search } },
            ],
          },
        },
      ];
    }

    const routes = await prisma.route.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        stops: true,
        driver: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            driverCode: true,
            plateNumber: true,
            activeRouteId: true,
          },
        },
      },
    });

    res.json({
      routes: routes.map((r) => ({
        ...serializeRoute(r),
        isActive: r.driver.activeRouteId === r.id,
        driver: {
          id: r.driver.id,
          fullName: r.driver.fullName,
          phone: maskPhoneForRole(r.driver.phone, req.adminRole) ?? '',
          driverCode: r.driver.driverCode,
          plateNumber: r.driver.plateNumber,
        },
      })),
    });
  }),
);

// Safe manual GeezSMS test routes (protected by SETTINGS_MANAGE)
adminRouter.get(
  '/sms/balance',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (_req, res) => {
    const result = await checkBalance();
    res.json(result);
  }),
);

adminRouter.post(
  '/sms/test-send',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        phone: z.string().trim().min(9),
        msg: z.string().trim().min(1).max(335),
        callback: z.string().url().optional(),
      })
      .parse(req.body);
    const result = await sendSingleSms(body);
    res.json(result);
  }),
);

adminRouter.post(
  '/sms/test-otp',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        phone: z.string().trim().min(9),
      })
      .parse(req.body);
    const result = await sendOtp(body);
    res.json(result);
  }),
);

adminRouter.post(
  '/sms/test-bulk',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        contacts: z
          .array(
            z.object({
              phone_number: z.string().trim().min(9),
              fname: z.string().trim().optional(),
              lname: z.string().trim().optional(),
            }),
          )
          .min(1),
        msg: z.string().trim().min(1),
        notify_url: z.string().url(),
        sender_id: z.string().trim().optional(),
      })
      .parse(req.body);
    const result = await sendBulkSms(body);
    res.json(result);
  }),
);

// INSA & Production Security Readiness Checklist
adminRouter.get(
  '/security-checklist',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (req, res) => {
    const activeSuperAdminCount = await prisma.adminAccount.count({
      where: { role: AdminRole.SUPER_ADMIN, isActive: true },
    });

    const checks = [
      {
        id: 'node_env',
        label: 'Production NODE_ENV',
        passed: env.NODE_ENV === 'production',
        detail: `NODE_ENV=${env.NODE_ENV}`,
      },
      {
        id: 'jwt_secret',
        label: 'Strong JWT_SECRET (>= 32 chars, non-default)',
        passed:
          env.JWT_SECRET !== 'dev-secret-change-before-production' &&
          env.JWT_SECRET.length >= 32,
        detail: `length=${env.JWT_SECRET.length}`,
      },
      {
        id: 'super_admin_account',
        label: 'Database Super Admin account provisioned',
        passed: activeSuperAdminCount > 0,
        detail: `${activeSuperAdminCount} active SUPER_ADMIN account(s)`,
      },
      {
        id: 'cors_origin',
        label: 'Restricted CORS_ORIGIN (no wildcard *)',
        passed: env.CORS_ORIGIN.trim() !== '*',
        detail: `CORS_ORIGIN=${env.CORS_ORIGIN}`,
      },
      {
        id: 'db_tls',
        label: 'TiDB TLS strict mode (sslaccept=strict)',
        passed: env.DATABASE_URL.includes('sslaccept=strict'),
        detail: env.DATABASE_URL.includes('sslaccept=strict') ? 'TLS enforced' : 'Missing sslaccept=strict',
      },
      {
        id: 'dev_otp_disabled',
        label: 'ALLOW_DEV_OTP disabled',
        passed: env.ALLOW_DEV_OTP !== 'true',
        detail: `ALLOW_DEV_OTP=${env.ALLOW_DEV_OTP}`,
      },
      {
        id: 'gateway_live',
        label: 'AddisPay payment gateway live configured',
        passed: isAddisPayLiveConfigured(),
        detail: `ADDISPAY_MODE=${env.ADDISPAY_MODE}`,
      },
      {
        id: 'geezsms',
        label: 'GeezSMS API token configured',
        passed: Boolean(env.GEEZSMS_TOKEN),
        detail: env.GEEZSMS_TOKEN ? 'Token configured' : 'Token missing',
      },
      {
        id: 'rate_limit_and_audit',
        label: 'Rate limiting, OTP lockout (5 tries), Helmet & AuditLog',
        passed: true,
        detail: 'Active on /api/v1',
      },
    ];

    const recentAuditLogs = await prisma.auditLog.findMany({
      where:
        req.adminRole === AdminRole.SUPER_ADMIN
          ? NON_MONEY_AUDIT_WHERE
          : undefined,
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    res.json({
      readyCount: checks.filter((c) => c.passed).length,
      totalCount: checks.length,
      checks,
      recentAuditLogs,
    });
  }),
);

const systemSettingsUpdateSchema = z.object({
  appName: z.string().trim().min(2).max(80),
  supportEmail: z.string().trim().email('Enter a valid support email address.').max(160),
  defaultLanguage: z.enum(['EN', 'AM']),
  maintenanceMode: z.boolean(),
  requireMfaForStaff: z.boolean(),
  minPasswordLength: z.coerce.number().int().min(6).max(32),
  maxFailedLoginAttempts: z.coerce.number().int().min(3).max(20),
  sessionTimeoutMinutes: z.coerce.number().int().min(5).max(10080),
  confirmPassword: z.string().optional(),
});

function serializeSystemSettings(
  row?: {
    appName: string;
    supportEmail: string;
    defaultLanguage: 'EN' | 'AM';
    maintenanceMode: boolean;
    requireMfaForStaff: boolean;
    minPasswordLength: number;
    maxFailedLoginAttempts: number;
    sessionTimeoutMinutes: number;
    updatedAt: Date;
  } | null,
) {
  return {
    appName: row?.appName ?? 'TarifPay',
    supportEmail: row?.supportEmail ?? 'support@tarifpay.et',
    defaultLanguage: row?.defaultLanguage ?? ('AM' as const),
    maintenanceMode: row?.maintenanceMode ?? false,
    requireMfaForStaff: row?.requireMfaForStaff ?? false,
    minPasswordLength: row?.minPasswordLength ?? 8,
    maxFailedLoginAttempts: row?.maxFailedLoginAttempts ?? 5,
    sessionTimeoutMinutes: row?.sessionTimeoutMinutes ?? 480,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

async function buildSystemStatusSnapshot() {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  let dbHealthy = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  const failedWebhooksLast24h = await prisma.auditLog.count({
    where: {
      action: { in: ['ADDISPAY_NOTIFY_FAILED', 'ADDISPAY_NOTIFY_IGNORED'] },
      createdAt: { gte: since24h },
    },
  });

  return {
    integrations: {
      addispayMode: env.ADDISPAY_MODE,
      addispayConfigured: isAddisPayLiveConfigured(),
      addispayBaseUrl: env.ADDISPAY_BASE_URL,
      addispayNotifyUrl: env.ADDISPAY_NOTIFY_URL,
      webhookSecretConfigured: false,
    },
    notifications: {
      smsConfigured: Boolean(env.GEEZSMS_TOKEN),
      smsProvider: 'GeezSMS v1',
      smsSenderId: env.GEEZSMS_SENDER_ID || null,
      pushConfigured: false,
      realtimeDriverEvents: 'SSE (/api/v1/trips/events)',
    },
    health: {
      apiHealthy: true,
      dbHealthy,
      failedWebhooksLast24h,
      nodeEnv: env.NODE_ENV,
    },
    backups: {
      provider: 'TiDB Cloud Serverless',
      scheduleNote: 'Managed automated snapshots in TiDB Cloud console',
      lastRestoreVerified: 'Not recorded in app (verify in TiDB Cloud)',
    },
  };
}

adminRouter.get(
  '/system-settings',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (_req, res) => {
    const [row, status] = await Promise.all([
      prisma.systemSetting.findUnique({ where: { id: 'default' } }),
      buildSystemStatusSnapshot(),
    ]);
    res.json({
      settings: serializeSystemSettings(row),
      status,
    });
  }),
);

adminRouter.patch(
  '/system-settings',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (req, res) => {
    const input = systemSettingsUpdateSchema.parse(req.body);
    const existing = await prisma.systemSetting.findUnique({
      where: { id: 'default' },
    });
    const current = serializeSystemSettings(existing);

    const sensitiveChanged =
      input.maintenanceMode !== current.maintenanceMode ||
      input.requireMfaForStaff !== current.requireMfaForStaff;

    if (sensitiveChanged) {
      if (!input.confirmPassword || !input.confirmPassword.trim()) {
        throw new HttpError(
          400,
          'Re-enter your password to confirm maintenance mode or MFA changes.',
        );
      }
      const actor = await resolveCurrentAdminAccount(req);
      if (!actor || !actor.isActive) {
        throw new HttpError(401, 'System Admin account not found or inactive.');
      }
      const pwValid = await bcrypt.compare(
        input.confirmPassword,
        actor.passwordHash,
      );
      if (!pwValid) {
        recordAuditLog({
          actorType: 'ADMIN',
          actorId: req.adminPhone ?? req.adminEmail,
          action: 'SYSTEM_SETTINGS_AUTH_FAILED',
          status: 'FAILURE',
          req,
          details: 'Invalid password confirmation for sensitive system setting change',
        });
        throw new HttpError(401, 'Incorrect password. No settings were changed.');
      }
    }

    const saved = await prisma.$transaction(async (tx) => {
      const nextSetting = await tx.systemSetting.upsert({
        where: { id: 'default' },
        create: {
          id: 'default',
          appName: input.appName,
          supportEmail: input.supportEmail,
          defaultLanguage: input.defaultLanguage,
          maintenanceMode: input.maintenanceMode,
          requireMfaForStaff: input.requireMfaForStaff,
          minPasswordLength: input.minPasswordLength,
          maxFailedLoginAttempts: input.maxFailedLoginAttempts,
          sessionTimeoutMinutes: input.sessionTimeoutMinutes,
          updatedById: req.adminId ?? null,
        },
        update: {
          appName: input.appName,
          supportEmail: input.supportEmail,
          defaultLanguage: input.defaultLanguage,
          maintenanceMode: input.maintenanceMode,
          requireMfaForStaff: input.requireMfaForStaff,
          minPasswordLength: input.minPasswordLength,
          maxFailedLoginAttempts: input.maxFailedLoginAttempts,
          sessionTimeoutMinutes: input.sessionTimeoutMinutes,
          updatedById: req.adminId ?? null,
        },
      });

      const nextSerialized = serializeSystemSettings(nextSetting);
      const diff = diffAuditValues(
        {
          appName: current.appName,
          supportEmail: current.supportEmail,
          defaultLanguage: current.defaultLanguage,
          maintenanceMode: current.maintenanceMode,
          requireMfaForStaff: current.requireMfaForStaff,
          minPasswordLength: current.minPasswordLength,
          maxFailedLoginAttempts: current.maxFailedLoginAttempts,
          sessionTimeoutMinutes: current.sessionTimeoutMinutes,
        },
        {
          appName: nextSerialized.appName,
          supportEmail: nextSerialized.supportEmail,
          defaultLanguage: nextSerialized.defaultLanguage,
          maintenanceMode: nextSerialized.maintenanceMode,
          requireMfaForStaff: nextSerialized.requireMfaForStaff,
          minPasswordLength: nextSerialized.minPasswordLength,
          maxFailedLoginAttempts: nextSerialized.maxFailedLoginAttempts,
          sessionTimeoutMinutes: nextSerialized.sessionTimeoutMinutes,
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: req.adminPhone ?? req.adminEmail,
        action: 'SYSTEM_SETTINGS_UPDATED',
        status: 'SUCCESS',
        targetType: 'SYSTEM_SETTING',
        targetId: nextSetting.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req,
        details: `app=${nextSetting.appName} lang=${nextSetting.defaultLanguage} maintenance=${nextSetting.maintenanceMode} mfa=${nextSetting.requireMfaForStaff} minPw=${nextSetting.minPasswordLength} maxFail=${nextSetting.maxFailedLoginAttempts} sessionMin=${nextSetting.sessionTimeoutMinutes}`,
      });

      return nextSetting;
    });

    const status = await buildSystemStatusSnapshot();
    res.json({
      settings: serializeSystemSettings(saved),
      status,
    });
  }),
);

adminRouter.post(
  '/system-settings/test-addispay',
  requirePermission('SETTINGS_MANAGE'),
  asyncHandler(async (_req, res) => {
    const baseUrl = env.ADDISPAY_BASE_URL.replace(/\/+$/, '');
    const started = Date.now();
    try {
      const resp = await fetch(baseUrl, {
        method: 'HEAD',
        signal: AbortSignal.timeout(8000),
      });
      res.json({
        reachable: true,
        statusCode: resp.status,
        latencyMs: Date.now() - started,
        mode: env.ADDISPAY_MODE,
        baseUrl,
        message: `Connected to ${baseUrl} (HTTP ${resp.status}) in ${Date.now() - started}ms.`,
      });
    } catch (err) {
      const causeCode =
        err &&
        typeof err === 'object' &&
        'cause' in err &&
        err.cause &&
        typeof err.cause === 'object' &&
        'code' in err.cause
          ? String((err.cause as { code?: unknown }).code ?? '')
          : '';
      res.json({
        reachable: false,
        statusCode: null,
        latencyMs: Date.now() - started,
        mode: env.ADDISPAY_MODE,
        baseUrl,
        message: `Could not reach ${baseUrl}${causeCode ? ` (${causeCode})` : ''}.`,
      });
    }
  }),
);

adminRouter.get(
  '/audit-logs',
  requirePermission('AUDIT_LOGS_VIEW'),
  asyncHandler(async (req, res) => {
    const rawPage = Number(req.query.page ?? 1);
    const rawPageSize = Number(req.query.pageSize ?? 20);
    const requestedPage =
      Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const pageSize =
      Number.isFinite(rawPageSize) && rawPageSize >= 1
        ? Math.min(50, Math.floor(rawPageSize))
        : 20;

    const dateParam = String(req.query.date ?? '').trim();
    const fromParam = String(req.query.from ?? '').trim();
    const toParam = String(req.query.to ?? '').trim();
    const actorTypeParam = String(req.query.actorType ?? '').trim().toUpperCase();
    const statusParam = String(req.query.status ?? '').trim().toUpperCase();
    const search = String(req.query.search ?? '').trim();

    const addisOffsetMs = 3 * 60 * 60 * 1000;
    const toAddisDateKey = (d: Date) =>
      new Date(d.getTime() + addisOffsetMs).toISOString().slice(0, 10);
    const isIsoDate = (val: string) => /^\d{4}-\d{2}-\d{2}$/.test(val);

    const nonMoneyWhere: Prisma.AuditLogWhereInput | undefined =
      req.adminRole === AdminRole.SUPER_ADMIN ? NON_MONEY_AUDIT_WHERE : undefined;

    const latestLog = await prisma.auditLog.findFirst({
      where: nonMoneyWhere,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { createdAt: true },
    });
    const latestDate = latestLog ? toAddisDateKey(latestLog.createdAt) : null;

    const where: Prisma.AuditLogWhereInput = {};
    if (nonMoneyWhere) {
      where.AND = [nonMoneyWhere];
    }
    let effectiveDate: string | null = null;

    if (dateParam.toLowerCase() === 'latest') {
      if (latestDate) {
        effectiveDate = latestDate;
        where.createdAt = {
          gte: new Date(`${latestDate}T00:00:00+03:00`),
          lte: new Date(`${latestDate}T23:59:59.999+03:00`),
        };
      }
    } else if (dateParam && isIsoDate(dateParam)) {
      const start = new Date(`${dateParam}T00:00:00+03:00`);
      const end = new Date(`${dateParam}T23:59:59.999+03:00`);
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
        effectiveDate = dateParam;
        where.createdAt = { gte: start, lte: end };
      }
    } else if (fromParam || toParam) {
      const createdFilter: Prisma.DateTimeFilter = {};
      if (fromParam && isIsoDate(fromParam)) {
        const start = new Date(`${fromParam}T00:00:00+03:00`);
        if (!Number.isNaN(start.getTime())) createdFilter.gte = start;
      }
      if (toParam && isIsoDate(toParam)) {
        const end = new Date(`${toParam}T23:59:59.999+03:00`);
        if (!Number.isNaN(end.getTime())) createdFilter.lte = end;
      }
      if (createdFilter.gte || createdFilter.lte) {
        where.createdAt = createdFilter;
      }
    }

    if (actorTypeParam && actorTypeParam !== 'ALL') {
      where.actorType = actorTypeParam;
    }
    if (statusParam && statusParam !== 'ALL') {
      where.status = statusParam;
    }
    if (search) {
      where.OR = [
        { action: { contains: search } },
        { actorId: { contains: search } },
        { actorType: { contains: search } },
        { details: { contains: search } },
        { ip: { contains: search } },
      ];
    }

    const total = await prisma.auditLog.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);

    const items = await prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    res.json({
      items: items.map((item) => ({
        id: item.id,
        actorType: item.actorType,
        actorId: item.actorId,
        action: item.action,
        status: item.status,
        targetType: item.targetType,
        targetId: item.targetId,
        previousValues: item.previousValues,
        newValues: item.newValues,
        ip: item.ip,
        details: item.details,
        createdAt: item.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
      totalPages,
      latestDate,
      effectiveDate,
    });
  }),
);

// Commission Agreement & Withdrawal Rules (Stage b)
async function getCommissionHistory() {
  const logs = await prisma.auditLog.findMany({
    where: { action: 'COMMISSION_CONFIG_UPDATED' },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  return logs.map((l) => ({
    id: l.id,
    actorId: l.actorId,
    status: l.status,
    details: l.details,
    createdAt: l.createdAt.toISOString(),
  }));
}

adminRouter.get(
  '/commission-config',
  requirePermission('FINANCIAL_SETTINGS_MANAGE'),
  asyncHandler(async (_req, res) => {
    const [config, history] = await Promise.all([
      getCommissionConfigView(),
      getCommissionHistory(),
    ]);
    res.json({ config, history });
  }),
);

const commissionConfigUpdateSchema = z.object({
  commissionPercent: z.union([z.number(), z.string()]),
  addispaySharePercent: z.union([z.number(), z.string()]).optional(),
  tarifpaySharePercent: z.union([z.number(), z.string()]).optional(),
  withdrawalsEnabled: z.boolean().default(false),
  minWithdrawalBirr: z.union([z.number(), z.string()]).default(50),
  maxWithdrawalBirr: z.union([z.number(), z.string()]).default(25000),
  dailyWithdrawalLimitBirr: z.union([z.number(), z.string()]).default(50000),
  reason: z.string().trim().max(200).optional(),
});

adminRouter.patch(
  '/commission-config',
  requirePermission('FINANCIAL_SETTINGS_MANAGE'),
  asyncHandler(async (req, res) => {
    const parsed = commissionConfigUpdateSchema.parse(req.body);
    const validated = validateCommissionInput(parsed);

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await getCommissionConfigRecord(tx);

      const prevSummary = existing
        ? `rate=${Number(existing.commissionPercent).toFixed(2)}% min=${Number(existing.minWithdrawalBirr).toFixed(2)} max=${Number(existing.maxWithdrawalBirr).toFixed(2)} daily=${Number(existing.dailyWithdrawalLimitBirr).toFixed(2)} withdrawals=${existing.withdrawalsEnabled}`
        : 'unconfigured';

      const prevSnapshot: Record<string, unknown> | null = existing
        ? {
          isConfigured: existing.isConfigured,
          commissionPercent: Number(existing.commissionPercent).toFixed(2),
          addispaySharePercent: Number(existing.addispaySharePercent).toFixed(2),
          tarifpaySharePercent: Number(existing.tarifpaySharePercent).toFixed(2),
          withdrawalsEnabled: existing.withdrawalsEnabled,
          minWithdrawalBirr: Number(existing.minWithdrawalBirr).toFixed(2),
          maxWithdrawalBirr: Number(existing.maxWithdrawalBirr).toFixed(2),
          dailyWithdrawalLimitBirr: Number(existing.dailyWithdrawalLimitBirr).toFixed(2),
        }
        : null;

      const nextSaved = existing
        ? await tx.commissionConfig.update({
          where: { id: existing.id },
          data: {
            isConfigured: true,
            ...validated,
            updatedById: req.adminId ?? null,
          },
          include: {
            updatedBy: {
              select: { id: true, fullName: true, phone: true },
            },
          },
        })
        : await tx.commissionConfig.create({
          data: {
            isConfigured: true,
            ...validated,
            updatedById: req.adminId ?? null,
          },
          include: {
            updatedBy: {
              select: { id: true, fullName: true, phone: true },
            },
          },
        });

      const nextSnapshot: Record<string, unknown> = {
        isConfigured: true,
        commissionPercent: validated.commissionPercent.toFixed(2),
        addispaySharePercent: validated.addispaySharePercent.toFixed(2),
        tarifpaySharePercent: validated.tarifpaySharePercent.toFixed(2),
        withdrawalsEnabled: validated.withdrawalsEnabled,
        minWithdrawalBirr: validated.minWithdrawalBirr.toFixed(2),
        maxWithdrawalBirr: validated.maxWithdrawalBirr.toFixed(2),
        dailyWithdrawalLimitBirr: validated.dailyWithdrawalLimitBirr.toFixed(2),
        ...(parsed.reason ? { reason: parsed.reason } : {}),
      };

      const diff = diffAuditValues(prevSnapshot, nextSnapshot);
      const nextSummary = `rate=${validated.commissionPercent.toFixed(2)}% min=${validated.minWithdrawalBirr.toFixed(2)} max=${validated.maxWithdrawalBirr.toFixed(2)} daily=${validated.dailyWithdrawalLimitBirr.toFixed(2)} withdrawals=${validated.withdrawalsEnabled}`;
      const reasonText = parsed.reason ? ` | reason=${parsed.reason}` : '';

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: req.adminPhone ?? req.adminEmail,
        action: 'COMMISSION_CONFIG_UPDATED',
        status: 'SUCCESS',
        targetType: 'COMMISSION_CONFIG',
        targetId: nextSaved.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req,
        details: `${prevSummary} -> ${nextSummary}${reasonText}`,
      });

      return nextSaved;
    });

    const history = await getCommissionHistory();
    res.json({
      config: serializeCommissionConfig(saved),
      history,
    });
  }),
);

// Refund Requests Workflow (Stage d)
adminRouter.get(
  '/refund-requests',
  requirePermission('REFUNDS_REQUEST', 'REFUNDS_APPROVE'),
  asyncHandler(async (req, res) => {
    const statusParam = String(req.query.status ?? 'ALL').toUpperCase();
    const where: Prisma.RefundRequestWhereInput = {};
    if (
      statusParam === 'PENDING' ||
      statusParam === 'APPROVED' ||
      statusParam === 'REJECTED' ||
      statusParam === 'COMPLETED'
    ) {
      where.status = statusParam as RefundRequestStatus;
    }

    const items = await prisma.refundRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        driver: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            driverCode: true,
            plateNumber: true,
            balance: true,
          },
        },
        passenger: {
          select: { id: true, fullName: true, phone: true },
        },
        requestedBy: {
          select: { id: true, fullName: true, role: true },
        },
        reviewedBy: {
          select: { id: true, fullName: true, role: true },
        },
        completedBy: {
          select: { id: true, fullName: true, role: true },
        },
      },
    });

    res.json({
      refundRequests: items.map((item) =>
        serializeRefundRequest(item, req.adminRole),
      ),
    });
  }),
);

const createRefundRequestSchema = z.object({
  merchOrderId: z.string().trim().min(4).max(64),
  seatNumbers: z.array(z.coerce.number().int().min(1).max(40)).optional(),
  reason: z.string().trim().min(5).max(300),
});

adminRouter.post(
  '/refund-requests',
  requirePermission('REFUNDS_REQUEST'),
  asyncHandler(async (req, res) => {
    if (!req.adminId) {
      throw new HttpError(401, 'Staff account ID required.');
    }
    const input = createRefundRequestSchema.parse(req.body);
    const created = await createRefundRequest({
      merchOrderId: input.merchOrderId,
      seatNumbers: input.seatNumbers,
      reason: input.reason,
      requestedById: req.adminId,
      actorLabel: req.adminPhone ?? req.adminEmail ?? req.adminId,
      req,
    });

    res.status(201).json({
      refundRequest: serializeRefundRequest(created, req.adminRole),
    });
  }),
);

const reviewRefundSchema = z.object({
  reviewNote: z.string().trim().max(300).optional(),
});

adminRouter.patch(
  '/refund-requests/:id/approve',
  requirePermission('REFUNDS_APPROVE'),
  asyncHandler(async (req, res) => {
    if (!req.adminId) {
      throw new HttpError(401, 'Staff account ID required.');
    }
    const id = String(req.params.id);
    const { reviewNote } = reviewRefundSchema.parse(req.body ?? {});
    const result = await approveRefundRequest({
      requestId: id,
      reviewerId: req.adminId,
      reviewerLabel: req.adminPhone ?? req.adminEmail ?? req.adminId,
      reviewNote,
      req,
    });

    res.json({
      ok: true,
      refundRequest: serializeRefundRequest(result.refundRequest, req.adminRole),
      invalidatedEntryNumbers: result.invalidatedEntryNumbers,
    });
  }),
);

const rejectRefundSchema = z.object({
  reviewNote: z.string().trim().min(3).max(300),
});

adminRouter.patch(
  '/refund-requests/:id/reject',
  requirePermission('REFUNDS_APPROVE'),
  asyncHandler(async (req, res) => {
    if (!req.adminId) {
      throw new HttpError(401, 'Staff account ID required.');
    }
    const id = String(req.params.id);
    const { reviewNote } = rejectRefundSchema.parse(req.body);
    const updated = await rejectRefundRequest({
      requestId: id,
      reviewerId: req.adminId,
      reviewerLabel: req.adminPhone ?? req.adminEmail ?? req.adminId,
      reviewNote,
      req,
    });

    res.json({
      ok: true,
      refundRequest: serializeRefundRequest(updated, req.adminRole),
    });
  }),
);

const completeRefundSchema = z.object({
  transferReference: z
    .string()
    .trim()
    .min(3, 'Enter the manual payout/transfer reference (min 3 chars).')
    .max(128),
});

adminRouter.patch(
  '/refund-requests/:id/complete',
  requirePermission('REFUNDS_APPROVE'),
  asyncHandler(async (req, res) => {
    if (!req.adminId) {
      throw new HttpError(401, 'Staff account ID required.');
    }
    const id = String(req.params.id);
    const { transferReference } = completeRefundSchema.parse(req.body);
    const updated = await completeRefundRequest({
      requestId: id,
      completedById: req.adminId,
      completedByLabel: req.adminPhone ?? req.adminEmail ?? req.adminId,
      transferReference,
      req,
    });

    res.json({
      ok: true,
      refundRequest: serializeRefundRequest(updated, req.adminRole),
    });
  }),
);
