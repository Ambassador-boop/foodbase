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
 *
 * Why a GET that writes. This is the one write in the app reachable by GET, and
 * it is deliberate rather than an oversight:
 *
 *  - It has to be a navigation. The exchange happens while the browser is on its
 *    way to a page, and a page load cannot POST. The proxy cannot do it either:
 *    it runs on the edge with no database, and a Server Component cannot set a
 *    cookie. A redirect target is the only thing that can both write and set a
 *    cookie in one hop.
 *  - It stops repeating itself. The exchange only runs when the request carries
 *    no session cookie at all (see readToken in lib/session.ts). The first
 *    answer sets one, and every later request from that browser holds it, so
 *    this route redirects without writing again. A refresh or a prefetch after
 *    that point cannot mint a second session. Until the browser stores the new
 *    cookie, a request carrying only the old token can still create one: the
 *    old token is a stateless JWT, so it cannot be marked spent. That window is
 *    bounded by LEGACY_TOKEN_UNTIL, after which no old token is accepted.
 *  - It cannot be driven from another site. It only acts on a cookie the browser
 *    already holds, it reads no request body, and it answers with a redirect to
 *    a target that passes the allow-list in lib/hosts.ts.
 *
 * `Cache-Control: no-store` on every response is the other half of that: the
 * answer depends on the caller's cookie, so no cache may keep it, and a shared
 * cache must never hand one person's redirect to another.
 */
/** Every answer here depends on the caller's cookie, so nothing may cache it. */
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get('next');
  const safeNext = safeNextTarget(next);
  const session = await getSession();

  if (!session) {
    const target = `${accountsUrl('/sign-in')}?next=${encodeURIComponent(next || '/')}`;
    return NextResponse.redirect(target, { status: 307, headers: NO_STORE });
  }

  const path = safeNext ?? defaultLandingPath(session.activeRole);
  const location = path.startsWith('http') ? path : `${request.nextUrl.origin}${path}`;
  return NextResponse.redirect(location, { status: 307, headers: NO_STORE });
}
