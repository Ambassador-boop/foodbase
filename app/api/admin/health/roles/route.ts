import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/session';
import { handleUnexpected } from '@/lib/api/handler';
import { findRoleInconsistencies } from '@/lib/roles';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/health/roles
 *
 * Lists every account whose two role stores disagree: `users.role` is not one of
 * the rows in `user_roles`, or the single row it has says something else.
 *
 * Read only, and it runs the same query as `db/checks/roles_consistent.sql`, so
 * the answer the owner gets here and the answer they get from psql cannot
 * differ. `security.view` because it lists accounts.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission('security.view');
    if (!auth.ok) return auth.response;

    const inconsistent = await findRoleInconsistencies();

    return NextResponse.json(
      {
        checked: 'users.role against user_roles',
        consistent: inconsistent.length === 0,
        count: inconsistent.length,
        users: inconsistent,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleUnexpected(error, { where: 'GET /api/admin/health/roles', request });
  }
}
