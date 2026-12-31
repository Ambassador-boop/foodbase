import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  HOST_OVERRIDE_COOKIE,
  HOST_OVERRIDE_PARAM,
  effectiveHost,
  isHostKind,
  originFor,
  resolveRoute,
  type HostKind,
} from '@/lib/hosts';
import { SESSION_COOKIE_DEVELOPMENT, SESSION_COOKIE_PRODUCTION } from '@/lib/session/cookie';
import { LEGACY_COOKIE_NAME } from '@/lib/session/legacy';
import { csrfRejection } from '@/lib/csrf';
import { accountsUrl } from '@/lib/links';

/**
 * The proxy: host routing, the cheap auth gate, and CSRF for the API.
 *
 * Next.js 16 renamed the `middleware` file convention to `proxy`; `middleware.ts`
 * is deprecated. This is the supported convention for this version: a single
 * exported `proxy` function plus a `config.matcher`.
 *
 * What it does NOT do is decide whether someone is signed in. It runs on the
 * edge with no database, so it can only check that a cookie is present. The real
 * check is `getSession()` in lib/session.ts, which every protected page and route
 * calls on the Node runtime.
 *
 * Every decision about where a path lives comes from lib/hosts.ts, which is pure
 * and unit tested. Nothing here duplicates a routing rule.
 */

/** Median's WebView, which has to be sent to the dashboard from the storefront. */
function isMedianWebView(userAgent: string): boolean {
  return userAgent.includes('wv') && userAgent.toLowerCase().includes('median');
}

function hasCookie(request: NextRequest, name: string): boolean {
  return Boolean(request.cookies.get(name)?.value);
}

function withHostHeaders(
  response: NextResponse,
  input: { kind: HostKind; pathname: string; request: NextRequest },
): NextResponse {
  response.headers.set('x-fb-kind', input.kind);
  response.headers.set('x-fb-pathname', input.pathname);
  return response;
}

/** Carry the development host override on the response so it survives a link. */
function carryOverride(response: NextResponse, value: string | null): NextResponse {
  if (value) {
    response.cookies.set(HOST_OVERRIDE_COOKIE, value, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 8 });
  }
  return response;
}

function plainNotFound(): NextResponse {
  return new NextResponse('<!doctype html><title>Not found</title><h1>Not found</h1>', {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProduction = process.env.NODE_ENV === 'production';

  // ---- CSRF for the API -------------------------------------------------
  if (pathname.startsWith('/api')) {
    const rejection = csrfRejection({
      method: request.method,
      pathname,
      origin: request.headers.get('origin'),
      referer: request.headers.get('referer'),
      isProduction,
    });
    return rejection ?? NextResponse.next();
  }

  // ---- Which host is this really? ---------------------------------------
  const rawHost = request.headers.get('host') ?? request.nextUrl.host;
  const override = isProduction
    ? null
    : (request.nextUrl.searchParams.get(HOST_OVERRIDE_PARAM) ?? request.cookies.get(HOST_OVERRIDE_COOKIE)?.value ?? null);
  const resolved = effectiveHost({ host: rawHost, isProduction, override });
  const carry = isHostKind(override) ? override : null;

  const decision = resolveRoute({
    host: resolved.host,
    pathname,
    search,
    isProduction,
    override: null,
  });

  if (decision.type === 'not-found') return carryOverride(plainNotFound(), carry);

  if (decision.type === 'redirect') {
    return carryOverride(NextResponse.redirect(decision.location, decision.status), carry);
  }

  // ---- The auth gate: dash, admin and customer ---------------------------
  const guarded = resolved.kind === 'dash' || resolved.kind === 'admin' || resolved.kind === 'customer';
  if (guarded) {
    const hasSession =
      hasCookie(request, SESSION_COOKIE_PRODUCTION) || hasCookie(request, SESSION_COOKIE_DEVELOPMENT);
    const hasLegacy = hasCookie(request, LEGACY_COOKIE_NAME);

    if (!hasSession) {
      const returnPath = `${pathname}${search}`;
      if (hasLegacy) {
        // A browser still holding the old cookie: exchange it for a session in
        // one redirect, then continue to where it was going.
        return carryOverride(
          NextResponse.redirect(
            new URL(`${originFor(resolved.kind)}/api/auth/legacy-bridge?next=${encodeURIComponent(returnPath)}`),
            307,
          ),
          carry,
        );
      }
      const target = new URL(accountsUrl('/sign-in'));
      target.searchParams.set('next', `${originFor(resolved.kind)}${returnPath}`);
      return carryOverride(NextResponse.redirect(target, 307), carry);
    }
  }

  // ---- The storefront sends Median's WebView to the dashboard ------------
  if (resolved.kind === 'public' && pathname === '/' && isMedianWebView(request.headers.get('user-agent') || '')) {
    return carryOverride(NextResponse.redirect(originFor('dash'), 308), carry);
  }

  // ---- Serve it, rewritten if the host maps somewhere else --------------
  const requestHeaders = new Headers(request.headers);
  const internalPath = decision.type === 'rewrite' ? decision.pathname : pathname;
  requestHeaders.set('x-fb-kind', resolved.kind);
  requestHeaders.set('x-fb-pathname', internalPath);

  const response =
    decision.type === 'rewrite'
      ? NextResponse.rewrite(new URL(`${decision.pathname}${search}`, request.url), {
          request: { headers: requestHeaders },
        })
      : NextResponse.next({ request: { headers: requestHeaders } });

  withHostHeaders(response, { kind: resolved.kind, pathname: internalPath, request });

  // Only foodbase.ng is for search engines. The four signed-in hosts answer
  // `Disallow: /` in robots.txt; this header says the same thing for a crawler
  // that ignores robots.txt, and it cannot be lost to a proxy in front of us.
  if (resolved.kind !== 'public') {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  // The dashboard's own Median protection header, on the dash host only.
  if (resolved.kind === 'dash' && isMedianWebView(request.headers.get('user-agent') || '')) {
    response.headers.set('x-dashboard-protect', 'true');
  }

  return carryOverride(response, carry);
}

export const config = {
  /*
   * Everything except Next's own assets and anything with a file extension.
   * `/api` is included on purpose: the CSRF check runs there.
   */
  matcher: ['/((?!_next/static|_next/image|.*\\..*).*)'],
};
