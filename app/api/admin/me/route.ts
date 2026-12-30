import { NextRequest, NextResponse } from 'next/server'
import { requirePermission } from '@/lib/session'
import { getOne } from '@/lib/db'
import { fail } from '@/lib/api';

export const dynamic = 'force-dynamic'

/** Identity shown in the admin top bar. Admins only. */
export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission('dashboard.view')
    if (!auth.ok) return auth.response

    const user = await getOne(
      'SELECT id, email, first_name, last_name, role::text AS role FROM users WHERE id = $1',
      [auth.session.userId],
    ) as { id: string; email: string; first_name: string | null; last_name: string | null; role: string } | null

    const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim()

    return NextResponse.json({
      userId: auth.session.userId,
      email: user?.email ?? null,
      name: name || 'Platform admin',
      role: auth.session.activeRole,
      adminRole: auth.session.adminRole,
      permissions: auth.session.permissions,
    })
  } catch (error) {
    console.error('[admin] me failed', error)
    return fail('FAILED_LOAD_ADMIN', 'Failed to load admin profile', 500)
  }
}
