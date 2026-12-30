import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { accountsUrl } from '@/lib/links';
import { defaultLandingPath, safeNextTarget } from '@/lib/hosts';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/legacy-bridge?next=/orders
 *
 * The one place an old `auth_token` cookie is turned into a session during a
 * page load.
 *
 * Why a redirect and not a silent exchange in the proxy: creating a session
 * needs a database write, and the proxy runs on the edge with no database. Why
 * not in the page: a Server Component cannot set a cookie. So the proxy sends a
 * request that still carries only the old cookie here, this route handler
 * creates the session and sets the new cookie, and the browser continues to
 * where it was going. The person sees a redirect, not a sign-in form.
 */
export async function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get('next');
  const safeNext = safeNextTarget(next);
  const session = await getSession();

  if (!session) {
    const target = `${accountsUrl('/sign-in')}?next=${encodeURIComponent(next || '/')}`;
    return NextResponse.redirect(target, 307);
  }

  const path = safeNext ?? defaultLandingPath(session.activeRole);
  const location = path.startsWith('http') ? path : `${request.nextUrl.origin}${path}`;
  return NextResponse.redirect(location, 307);
}
