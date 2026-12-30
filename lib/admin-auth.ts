/**
 * The old admin guard, kept as a thin wrapper.
 *
 * Every route under app/api/admin now calls `requirePermission('<permission>')`
 * from lib/session.ts, which checks the admin role's permission rather than the
 * single `role === 'admin'` test this used to make. Nothing in the app should
 * import this module any more; it stays only so a caller that was missed still
 * compiles and still refuses the wrong person.
 *
 * @deprecated Use `requirePermission` from '@/lib/session'.
 */

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';

export async function requireAdmin(_req?: Request): Promise<{ userId: string } | NextResponse> {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.activeRole !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return { userId: session.userId };
}

export function isAdminAuth(value: { userId: string } | NextResponse): value is { userId: string } {
  return !(value instanceof NextResponse);
}
