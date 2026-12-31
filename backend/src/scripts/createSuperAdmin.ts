import { AdminRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { maskPhone, recordSensitiveAuditLog } from '../services/auditLog.service';
import { normalizePhone } from '../utils/driverSerializer';

function toCanonicalPhone(raw: string): string {
  const digits = normalizePhone(raw);
  if (/^[97]\d{8}$/.test(digits)) {
    return `+251${digits}`;
  }
  const allDigits = raw.replace(/\D/g, '');
  return allDigits ? `+${allDigits}` : raw.trim();
}

const createSuperAdminSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120),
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
  profilePicture: z
    .string()
    .trim()
    .max(60000, 'Profile picture URL/data is too large.')
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) =>
        v === null ||
        v === undefined ||
        /^https?:\/\//i.test(v) ||
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(v),
      'Profile picture must be an http/https URL or base64 image data URI.',
    ),
});

interface ParsedArgs {
  help: boolean;
  fullName?: string;
  phone?: string;
  email?: string;
  password?: string;
  profilePicture?: string;
}

function parseArgs(argv: string[]): ParsedArgs {
  const result: ParsedArgs = { help: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      result.help = true;
    } else if (arg === '--full-name' && argv[i + 1] !== undefined) {
      result.fullName = argv[++i];
    } else if (arg === '--phone' && argv[i + 1] !== undefined) {
      result.phone = argv[++i];
    } else if (arg === '--email' && argv[i + 1] !== undefined) {
      result.email = argv[++i];
    } else if (arg === '--password' && argv[i + 1] !== undefined) {
      result.password = argv[++i];
    } else if (arg === '--profile-picture' && argv[i + 1] !== undefined) {
      result.profilePicture = argv[++i];
    }
  }

  return result;
}

function printUsage() {
  console.log(`Create the TarifPay Super Admin account (role: SUPER_ADMIN).
Replaces any previous SUPER_ADMIN accounts in AdminAccount.

Usage:
  npm run admin:create-super -- --full-name "Full Name" --phone "+251911223344" --password "StrongPassword123!" [--email "superadmin@tarifpay.com"] [--profile-picture "https://..."]

Environment variables (optional fallback):
  SUPER_ADMIN_FULL_NAME
  SUPER_ADMIN_PHONE
  SUPER_ADMIN_PASSWORD
  SUPER_ADMIN_EMAIL
  SUPER_ADMIN_PROFILE_PICTURE`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const rawFullName =
    args.fullName ?? process.env.SUPER_ADMIN_FULL_NAME ?? '';
  const rawPhone = args.phone ?? process.env.SUPER_ADMIN_PHONE ?? '';
  const rawEmail = args.email ?? process.env.SUPER_ADMIN_EMAIL ?? null;
  const rawPassword = args.password ?? process.env.SUPER_ADMIN_PASSWORD ?? '';
  const rawProfilePicture =
    args.profilePicture ?? process.env.SUPER_ADMIN_PROFILE_PICTURE ?? null;

  if (!rawFullName || !rawPhone || !rawPassword) {
    printUsage();
    throw new Error(
      'Missing required arguments: --full-name, --phone, and --password are required.',
    );
  }

  const parsed = createSuperAdminSchema.parse({
    fullName: rawFullName,
    phone: rawPhone,
    email: rawEmail,
    password: rawPassword,
    profilePicture: rawProfilePicture,
  });

  const passwordHash = await bcrypt.hash(parsed.password, 12);

  const { removedCount, account } = await prisma.$transaction(async (tx) => {
    const deleteOr: Array<{ role?: AdminRole; phone?: string; email?: string }> = [
      { role: AdminRole.SUPER_ADMIN },
      { phone: parsed.phone },
    ];
    if (parsed.email) {
      deleteOr.push({ email: parsed.email });
    }

    const toReplace = await tx.adminAccount.findMany({
      where: { OR: deleteOr },
      select: {
        id: true,
        fullName: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    const deletedSuper = await tx.adminAccount.deleteMany({
      where: { OR: deleteOr },
    });

    const created = await tx.adminAccount.create({
      data: {
        fullName: parsed.fullName,
        phone: parsed.phone,
        email: parsed.email,
        passwordHash,
        profilePicture: parsed.profilePicture,
        role: AdminRole.SUPER_ADMIN,
        isActive: true,
      },
    });

    await recordSensitiveAuditLog(tx, {
      actorType: 'SYSTEM',
      actorId: maskPhone(created.phone),
      action: 'SUPER_ADMIN_CREATED_BY_SCRIPT',
      status: 'SUCCESS',
      targetType: 'STAFF',
      targetId: created.id,
      previousValues:
        toReplace.length > 0
          ? {
              replacedAccounts: toReplace.map((r) => ({
                id: r.id,
                fullName: r.fullName,
                phone: maskPhone(r.phone),
                role: r.role,
                startedAt: r.createdAt.toISOString(),
              })),
            }
          : null,
      newValues: {
        fullName: created.fullName,
        phone: created.phone,
        email: created.email,
        role: created.role,
        isActive: created.isActive,
      },
      details: `Created SUPER_ADMIN (${created.fullName}); removed ${deletedSuper.count} previous account(s)`,
    });

    return { removedCount: deletedSuper.count, account: created };
  });

  console.log(
    JSON.stringify(
      {
        removedPreviousAccounts: removedCount,
        superAdmin: {
          id: account.id,
          fullName: account.fullName,
          phone: account.phone,
          email: account.email,
          profilePicture: account.profilePicture ? '[set]' : null,
          role: account.role,
          isActive: account.isActive,
          createdAt: account.createdAt.toISOString(),
        },
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
