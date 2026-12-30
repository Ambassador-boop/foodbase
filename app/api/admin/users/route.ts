import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/session';
import { sql } from '@/lib/db';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { fail, parseBody } from '@/lib/api';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { isRole } from '@/lib/permissions';

/**
 * An account created by an admin.
 *
 * `role` is constrained to the roles the product actually uses; `password_hash`
 * is accepted as sent because this endpoint predates the password helper and is
 * not used to sign anyone in. Both are flagged in the report.
 */
const AdminUserBody = z.object({
  first_name: z.string().trim().min(1, 'Missing required fields').max(60),
  last_name: z.string().trim().min(1, 'Missing required fields').max(60),
  email: z.string().trim().min(1, 'Missing required fields').email('Enter a valid email address').max(320),
  phone: z.string().trim().max(40).nullish(),
  role: z.enum(['admin', 'business_owner', 'customer', 'staff'], {
    errorMap: () => ({ message: 'Missing required fields' }),
  }),
  admin_role: z.enum(['owner', 'finance', 'support', 'viewer']).nullish(),
  password_hash: z.string().max(500).nullish(),
});

export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission('users.view')
    if (!auth.ok) return auth.response

    const users = await sql.query(
      'SELECT id, first_name, last_name, email, phone, role, is_active, created_at FROM users ORDER BY created_at DESC'
    );

    return NextResponse.json({ users: users || [] });
  } catch (error) {
    console.error('Error fetching users:', error);
    return fail('INTERNAL_SERVER_ERROR', 'Internal Server Error', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission('users.manage')
    if (!auth.ok) return auth.response

    const parsed = await parseBody(request, AdminUserBody, 'Check the account details.');
    if (!parsed.ok) return parsed.response;
    const { first_name, last_name, email, phone, role: userRole, admin_role, password_hash } = parsed.data;

    const userId = `usr_${nanoid(14)}`;

    await sql.query(
      'INSERT INTO users (id, first_name, last_name, email, phone, role, admin_role, password_hash, is_active, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())',
      [
        userId,
        first_name,
        last_name,
        email,
        phone || null,
        userRole,
        userRole === 'admin' ? (admin_role || 'viewer') : null,
        password_hash || null,
        true,
      ]
    );

    // Membership, so the new account can sign in and pick its role.
    if (isRole(userRole)) {
      await sql.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        userId,
        userRole,
      ]);
    }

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

    const user = await sql.query(
      'SELECT id, first_name, last_name, email, phone, role, is_active, created_at FROM users WHERE id = $1',
      [userId]
    );

    return NextResponse.json({ user: user[0] }, { status: 201 });
  } catch (error) {
    console.error('Error creating user:', error);
    return fail('INTERNAL_SERVER_ERROR', 'Internal Server Error', 500);
  }
}
