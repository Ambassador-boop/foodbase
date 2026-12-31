import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/session';
import { sql, query, getOne } from '@/lib/db';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { fail, parseBody } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { ADMIN_ROLES, ROLES } from '@/lib/permissions';
import { setPrimaryRole } from '@/lib/roles';
import { createSetPasswordInvite } from '@/lib/auth/set-password';

/**
 * An account created by an admin.
 *
 * There is no `password_hash` field, and `.strict()` is what enforces that: a
 * request that carries one is refused with 422 rather than having it quietly
 * ignored, so no client can set a password for somebody else and no hash ever
 * travels in a request body.
 *
 * The account is created with no password at all. The person is emailed a
 * single-use link (48 hours, hash stored) to choose their own, which is why the
 * response says whether the email went out.
 *
 * `role` is limited to the three roles the database's `user_role` enum actually
 * has. The old body also accepted `staff`, which no enum value matches: a request
 * using it failed at the insert.
 */
export const AdminUserBody = z
  .object({
    first_name: z.string().trim().min(1, 'Missing required fields').max(60),
    last_name: z.string().trim().min(1, 'Missing required fields').max(60),
    email: z.string().trim().min(1, 'Missing required fields').email('Enter a valid email address').max(320),
    phone: z.string().trim().max(40).nullish(),
    role: z.enum(ROLES, { errorMap: () => ({ message: 'Choose a role for this account.' }) }),
    admin_role: z.enum(ADMIN_ROLES).nullish(),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission('users.view');
    if (!auth.ok) return auth.response;

    const users = await sql.query(
      'SELECT id, first_name, last_name, email, phone, role, is_active, created_at FROM users ORDER BY created_at DESC'
    );

    return NextResponse.json({ users: users || [] });
  } catch (error) {
    return handleUnexpected(error, { where: 'GET /api/admin/users', request });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission('users.manage');
    if (!auth.ok) return auth.response;

    const parsed = await parseBody(request, AdminUserBody, 'Check the account details.');
    if (!parsed.ok) return parsed.response;
    const { first_name, last_name, email, phone, role: userRole, admin_role } = parsed.data;

    // The admin role is the only field that decides what someone can do inside
    // the admin console, so only an owner hands it out. This is the same rule
    // the edit route applies to changes.
    const grantsAdminRole = userRole === 'admin' || Boolean(admin_role);
    if (grantsAdminRole && auth.session.adminRole !== 'owner') {
      return fail('ADMIN_ROLE_FORBIDDEN', 'Only an owner can create an admin.', 403);
    }

    const existing = await getOne('SELECT id FROM users WHERE lower(email) = lower($1)', [email]);
    if (existing) {
      return fail('EMAIL_TAKEN', 'An account already uses this email.', 409, {
        email: ['Sign in instead, or use a different address.'],
      });
    }

    const userId = `usr_${nanoid(14)}`;

    // No password_hash: the account exists and cannot be signed in to until the
    // person follows the emailed link.
    await query(
      `INSERT INTO users (id, first_name, last_name, email, phone, role, admin_role, password_hash, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, NOW(), NOW())`,
      [
        userId,
        first_name,
        last_name,
        email,
        phone || null,
        userRole,
        userRole === 'admin' ? admin_role || 'viewer' : null,
        true,
      ],
    );

    // Both role stores, in one transaction, with an audit row.
    const granted = await setPrimaryRole(userId, userRole, {
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
      source: 'admin.users.create',
    });
    if (!granted.ok) return fail('ROLE_WRITE_FAILED', granted.message, 422);

    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'admin.user_created',
      targetType: 'user',
      targetId: userId,
      metadata: { role: userRole, adminRole: userRole === 'admin' ? admin_role || 'viewer' : null },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    // The set-password link. A failed send is reported, not thrown: the account
    // exists and an admin can send another link.
    const invite = await createSetPasswordInvite({ userId, email, firstName: first_name });

    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'admin.user_invited',
      targetType: 'user',
      targetId: userId,
      metadata: { sent: invite.sent, expiresAt: invite.expiresAt.toISOString() },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    const user = await sql.query(
      'SELECT id, first_name, last_name, email, phone, role, is_active, created_at FROM users WHERE id = $1',
      [userId]
    );

    return NextResponse.json(
      {
        user: user[0],
        invite: { sent: invite.sent, expiresAt: invite.expiresAt.toISOString() },
        ...(invite.sent ? {} : { warning: 'The account was created but the email could not be sent. Send another link.' }),
      },
      { status: 201 },
    );
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/admin/users', request });
  }
}
