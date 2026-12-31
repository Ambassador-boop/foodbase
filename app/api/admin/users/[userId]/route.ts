import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/lib/db';
import { parseBody, parseParams, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';
import { requirePermission } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { ADMIN_ROLES, ROLES, isAdminRole } from '@/lib/permissions';
import { setPrimaryRole } from '@/lib/roles';

/** A user id from the URL. */
const UserIdParam = z.object({
  userId: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/, 'That user reference is not valid.'),
});

/**
 * An admin editing an account.
 *
 * `role` and `admin_role` are the two fields that change what a person can do, so
 * both are constrained here rather than passed through, and `.strict()` refuses
 * anything else: a request carrying `password_hash` gets 422, because a password
 * is never set through this route.
 *
 * `role` is limited to the three values the `user_role` enum has.
 */
export const AdminUserUpdateBody = z
  .object({
    first_name: z.string().trim().min(1, 'Missing required fields').max(60),
    last_name: z.string().trim().min(1, 'Missing required fields').max(60),
    email: z.string().trim().min(1, 'Missing required fields').email('Enter a valid email address').max(320),
    phone: z.string().trim().max(40).nullish(),
    role: z.enum(ROLES, { errorMap: () => ({ message: 'Choose a role for this account.' }) }),
    admin_role: z.enum(ADMIN_ROLES).nullish(),
    is_active: z.boolean({ invalid_type_error: 'Missing required fields' }),
  })
  .strict();

interface TargetRow {
  id: string;
  role: string;
  admin_role: string | null;
}

/** How many owners the platform has. Used to refuse removing the last one. */
async function ownerCount(): Promise<number> {
  const raw = await sql.query("SELECT count(*)::int AS total FROM users WHERE role = 'admin' AND admin_role = 'owner'");
  const rows = (Array.isArray(raw) ? raw : (raw as { rows?: unknown[] })?.rows ?? []) as Array<{ total?: number }>;
  return Number(rows[0]?.total ?? 0);
}

async function loadTarget(userId: string): Promise<TargetRow | null> {
  const raw = await sql.query('SELECT id, role::text AS role, admin_role FROM users WHERE id = $1', [userId]);
  const rows = (Array.isArray(raw) ? raw : (raw as { rows?: unknown[] })?.rows ?? []) as TargetRow[];
  return rows[0] ?? null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const auth = await requirePermission('users.view');
    if (!auth.ok) return auth.response;

    const parsedParams = parseParams(await params, UserIdParam);
    if (!parsedParams.ok) return parsedParams.response;
    const { userId } = parsedParams.data;

    const user = await sql.query(
      'SELECT id, first_name, last_name, email, phone, role, admin_role, is_active, created_at FROM users WHERE id = $1',
      [userId],
    );

    const rows = (Array.isArray(user) ? user : (user as { rows?: unknown[] })?.rows ?? []) as unknown[];
    if (rows.length === 0) return fail('USER_NOT_FOUND', 'User not found', 404);

    return NextResponse.json({ user: rows[0] });
  } catch (error) {
    return handleUnexpected(error, { where: 'GET /api/admin/users/[userId]', request });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const auth = await requirePermission('users.manage');
    if (!auth.ok) return auth.response;

    const parsed = await parseBody(request, AdminUserUpdateBody, 'Check the account details.');
    if (!parsed.ok) return parsed.response;
    const { first_name, last_name, email, phone, role: userRole, admin_role, is_active } = parsed.data;

    const parsedParams = parseParams(await params, UserIdParam);
    if (!parsedParams.ok) return parsedParams.response;
    const { userId } = parsedParams.data;

    const target = await loadTarget(userId);
    if (!target) return fail('USER_NOT_FOUND', 'User not found', 404);

    const nextAdminRole = admin_role === undefined ? target.admin_role : admin_role;
    const roleChanging = target.role !== userRole;
    const adminRoleChanging = (target.admin_role ?? null) !== (nextAdminRole ?? null);

    // Nobody edits their own admin role: it is the one field that could quietly
    // demote the person doing it, or promote them past what they were given.
    if (adminRoleChanging && userId === auth.session.userId) {
      return fail('SELF_ADMIN_ROLE', 'You cannot change your own admin role.', 403);
    }

    // Handing out or taking back an admin role is an owner's decision, including
    // the move from owner to anything else.
    if (adminRoleChanging && auth.session.adminRole !== 'owner') {
      return fail('ADMIN_ROLE_FORBIDDEN', 'Only an owner can change an admin role.', 403);
    }

    // The last owner cannot be demoted or moved off admin: there would be nobody
    // left who can manage staff.
    const targetIsOwner = target.role === 'admin' && target.admin_role === 'owner';
    const losesOwner =
      targetIsOwner &&
      (userRole !== 'admin' || nextAdminRole !== 'owner' || is_active === false);
    if (losesOwner && (await ownerCount()) <= 1) {
      return fail('LAST_OWNER', 'This is the last owner. Make another owner first.', 409);
    }

    await sql.query(
      `UPDATE users
          SET first_name = $1, last_name = $2, email = $3, phone = $4, role = $5,
              admin_role = $6, is_active = $7, updated_at = NOW()
        WHERE id = $8`,
      [
        first_name,
        last_name,
        email,
        phone || null,
        userRole,
        userRole === 'admin' ? (isAdminRole(nextAdminRole) ? nextAdminRole : 'viewer') : null,
        is_active,
        userId,
      ],
    );

    // Both role stores, in one transaction, with its own audit row. The update
    // above writes users.role as part of the edit; this makes sure the
    // membership table says the same thing.
    if (roleChanging) {
      const granted = await setPrimaryRole(userId, userRole, {
        actorUserId: auth.session.userId,
        actorRole: auth.session.activeRole,
        ip: clientIp(request),
        userAgent: request.headers.get('user-agent'),
        source: 'admin.users.update',
      });
      if (!granted.ok) return fail('ROLE_WRITE_FAILED', granted.message, 422);
    }

    if (roleChanging) {
      await recordAudit({
        actorUserId: auth.session.userId,
        actorRole: auth.session.activeRole,
        action: 'auth.role_changed',
        targetType: 'user',
        targetId: userId,
        metadata: { from: target.role, to: userRole },
        ip: clientIp(request),
        userAgent: request.headers.get('user-agent'),
      });
    }

    if (adminRoleChanging) {
      await recordAudit({
        actorUserId: auth.session.userId,
        actorRole: auth.session.activeRole,
        action: 'auth.admin_role_changed',
        targetType: 'user',
        targetId: userId,
        metadata: { from: target.admin_role, to: nextAdminRole },
        ip: clientIp(request),
        userAgent: request.headers.get('user-agent'),
      });
    }

    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'admin.user_updated',
      targetType: 'user',
      targetId: userId,
      metadata: { role: userRole, adminRole: nextAdminRole, isActive: is_active },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    const user = await sql.query(
      'SELECT id, first_name, last_name, email, phone, role, admin_role, is_active, created_at FROM users WHERE id = $1',
      [userId],
    );
    const rows = (Array.isArray(user) ? user : (user as { rows?: unknown[] })?.rows ?? []) as unknown[];

    return NextResponse.json({ user: rows[0] });
  } catch (error) {
    return handleUnexpected(error, { where: 'PUT /api/admin/users/[userId]', request });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const auth = await requirePermission('users.manage');
    if (!auth.ok) return auth.response;

    const parsedParams = parseParams(await params, UserIdParam);
    if (!parsedParams.ok) return parsedParams.response;
    const { userId } = parsedParams.data;

    const target = await loadTarget(userId);
    if (!target) return fail('USER_NOT_FOUND', 'User not found', 404);

    if (target.role === 'admin' && target.admin_role === 'owner' && (await ownerCount()) <= 1) {
      return fail('LAST_OWNER', 'This is the last owner. Make another owner first.', 409);
    }

    await sql.query('DELETE FROM users WHERE id = $1', [userId]);

    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'admin.user_deleted',
      targetType: 'user',
      targetId: userId,
      metadata: { role: target.role, adminRole: target.admin_role },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleUnexpected(error, { where: 'DELETE /api/admin/users/[userId]', request });
  }
}
