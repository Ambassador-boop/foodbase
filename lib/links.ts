/**
 * Every internal link, in one place.
 *
 * Two flavours, on purpose:
 *
 *  - `dashUrl(path)` and friends return an **absolute** URL on the right host.
 *    Use these where there is no current host to be relative to: emails, push
 *    notification payloads, and server code that hands a link to someone else.
 *
 *  - `dashHref(path)` and friends return the **clean path** that host serves,
 *    with no `/dashboard` or `/admin` prefix. Use these inside the app, so on
 *    dash.foodbase.ng a link to orders is `/orders` and the address bar never
 *    shows the internal route. They also keep preview deployments on the
 *    preview host, because a relative link cannot leave it.
 *
 * Nothing here reads a request or a cookie, so it is safe in a client component
 * and identical on the server.
 */

import { originFor, rootDomain, type HostKind } from './hosts';
function join(base: string, path: string): string {
  const clean = String(path || '').trim();
  if (!clean || clean === '/') return base;
  return `${base}${clean.startsWith('/') ? '' : '/'}${clean}`;
}

/** The clean path for a host: no prefix, one leading slash, no trailing slash. */
export function cleanPath(path: string): string {
  const raw = String(path || '').trim();
  if (!raw || raw === '/') return '/';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  return withSlash.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
}

function absolute(kind: HostKind, path: string): string {
  return join(originFor(kind, rootDomain()), cleanPath(path));
}

/** `https://foodbase.ng/pricing` */
export function siteUrl(path = ''): string {
  return absolute('public', path);
}

/** `https://accounts.foodbase.ng/sign-in` */
export function accountsUrl(path = ''): string {
  return absolute('accounts', path);
}

/** `https://dash.foodbase.ng/orders` */
export function dashUrl(path = ''): string {
  return absolute('dash', path);
}

/** `https://admin.foodbase.ng/revenue` */
export function adminUrl(path = ''): string {
  return absolute('admin', path);
}

/** `https://app.foodbase.ng` */
export function customerUrl(path = ''): string {
  return absolute('customer', path);
}

/** `/pricing`, for links rendered on the public host. */
export function siteHref(path = ''): string {
  return cleanPath(path);
}

/** `/sign-in`, for links rendered on the accounts host. */
export function accountsHref(path = ''): string {
  return cleanPath(path);
}

/** `/orders`, for links rendered on the dash host. */
export function dashHref(path = ''): string {
  return cleanPath(path);
}

/** `/revenue`, for links rendered on the admin host. */
export function adminHref(path = ''): string {
  return cleanPath(path);
}

/** `/`, for links rendered on the app host. */
export function customerHref(path = ''): string {
  return cleanPath(path);
}
