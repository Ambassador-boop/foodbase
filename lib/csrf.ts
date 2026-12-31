/**
 * CSRF for the API, without a token.
 *
 * Every non-GET request to `/api` must carry an `Origin` header whose host is
 * one of the five FoodBase hosts. A browser always sets `Origin` on a
 * cross-origin request and cannot be made to lie about it, so a form on another
 * site cannot drive this API. Two routes are exempt because they authenticate
 * themselves: the payment provider's webhook (a shared secret in the body
 * signature) and the cron route (CRON_SECRET).
 *
 * When `Origin` is missing the request is refused. That is the strict reading of
 * the rule and it is deliberate: "no Origin" is what a non-browser client sends,
 * and those clients must present the header or be refused.
 */

import { NextResponse } from 'next/server';
import { fail } from './api/response';
import { isHostLabel, normaliseHost, rootDomain } from './hosts';

/** Routes that authenticate themselves and are exempt. */
export const CSRF_EXEMPT_PATHS = ['/api/payments/webhook', '/api/cron'];

export function isCsrfExempt(pathname: string): boolean {
  return CSRF_EXEMPT_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Is this host one of ours? The apex, `www.`, the four subdomains
 * (accounts, dash, admin, app), and (outside production) localhost so the dev
 * server can call itself.
 */
export function isFoodBaseHost(host: string, options: { domain?: string; isProduction?: boolean } = {}): boolean {
  const domain = normaliseHost(options.domain ?? rootDomain());
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const name = normaliseHost(host);
  if (!name) return false;
  if (name === domain || name === `www.${domain}`) return true;
  const suffix = `.${domain}`;
  if (name.endsWith(suffix)) {
    // Labels, not kinds: the customer host is the label `app` and the kind
    // `customer`, so matching on kinds would refuse app.foodbase.ng here.
    const label = name.slice(0, -suffix.length).split('.').pop() || '';
    if (isHostLabel(label)) return true;
  }
  if (!isProduction) {
    const bare = name.split(':')[0] || '';
    if (bare === 'localhost' || bare === '127.0.0.1' || bare.endsWith('.localhost')) return true;
  }
  return false;
}

/** The host of an Origin (or Referer) value, or null when it is unusable. */
export function hostFromOrigin(value: string | null | undefined): string | null {
  const raw = (value || '').trim();
  if (!raw || raw === 'null') return null;
  try {
    return new URL(raw).host;
  } catch {
    return null;
  }
}

/**
 * The 403 to send, or null when the request may proceed.
 *
 * Callers pass the pieces they have rather than a Request, so this is testable
 * without a server.
 */
export function csrfRejection(input: {
  method: string;
  pathname: string;
  origin: string | null | undefined;
  referer?: string | null;
  domain?: string;
  isProduction?: boolean;
}): NextResponse | null {
  if (input.method === 'GET' || input.method === 'HEAD' || input.method === 'OPTIONS') return null;
  if (!input.pathname.startsWith('/api')) return null;
  if (isCsrfExempt(input.pathname)) return null;

  const originHost = hostFromOrigin(input.origin) ?? hostFromOrigin(input.referer ?? null);
  if (!originHost) {
    return fail('CSRF_ORIGIN_MISSING', 'This request did not come from FoodBase.', 403);
  }
  if (!isFoodBaseHost(originHost, { domain: input.domain, isProduction: input.isProduction })) {
    return fail('CSRF_ORIGIN_REJECTED', 'This request did not come from FoodBase.', 403);
  }
  return null;
}
