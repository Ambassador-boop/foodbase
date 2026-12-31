/**
 * Host routing for the five FoodBase hosts.
 *
 * One Next.js app serves five names:
 *
 *   foodbase.ng            the storefront and the public pages        -> public
 *   accounts.foodbase.ng   sign in, sign up, reset, verify            -> accounts
 *   dash.foodbase.ng       the restaurant dashboard                   -> dash
 *   admin.foodbase.ng      the platform admin                         -> admin
 *   app.foodbase.ng        the customer account                       -> customer
 *
 * Everything in this module is a pure function of its arguments: no database,
 * no cookies, no request object, no `next/headers`. That is what lets the proxy
 * (edge, no database) and the unit tests use the same code as the server.
 *
 * The domain comes from NEXT_PUBLIC_ROOT_DOMAIN: `foodbase.ng` in production,
 * `localhost:3000` in development, where `accounts.localhost:3000` and the rest
 * must work. A missing value falls back to `foodbase.ng` so a misconfigured
 * deployment still resolves rather than 500-ing on every request.
 */

export const HOST_KINDS = ['public', 'accounts', 'dash', 'admin', 'customer'] as const;

export type HostKind = (typeof HOST_KINDS)[number];

/** The subdomain label for each kind. `public` is the apex, with no label. */
export const HOST_LABELS: Record<Exclude<HostKind, 'public'>, string> = {
  accounts: 'accounts',
  dash: 'dash',
  admin: 'admin',
  customer: 'app',
};

export const DEFAULT_ROOT_DOMAIN = 'foodbase.ng';

/** Cookie and query parameter that pick a host outside production. */
export const HOST_OVERRIDE_PARAM = '__host';
export const HOST_OVERRIDE_COOKIE = '__host';

/** `foodbase.ng`, or `localhost:3000` in development. */
export function rootDomain(): string {
  const raw = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || '').trim();
  if (!raw) return DEFAULT_ROOT_DOMAIN;
  return raw.replace(/^\.+/, '').replace(/\/+$/, '').toLowerCase();
}

/** http for a local root domain, https for everything else. */
export function schemeFor(domain: string): 'http' | 'https' {
  const host = domain.split(':')[0] || '';
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost') ? 'http' : 'https';
}

/**
 * Lowercase, no trailing dot, no surrounding whitespace, no default port.
 *
 * The port matters: a Host header can legally arrive as `dash.foodbase.ng:443`,
 * and an unmatched host is served the storefront, so a dashboard request would
 * quietly land on the marketing site. Only the default ports are dropped;
 * `localhost:3000` keeps its port because that one is part of the host.
 */
export function normaliseHost(host: string): string {
  return String(host || '')
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '')
    .replace(/:(443|80)$/, '');
}

/**
 * True when a subdomain label is one FoodBase serves.
 *
 * The label and the kind are no longer the same string: the customer host is
 * the kind `customer` at the label `app`. Anything that inspects a host name
 * (`app.foodbase.ng`) must ask about labels, not kinds, or it will refuse the
 * customer host.
 */
export function isHostLabel(label: string): boolean {
  return (Object.values(HOST_LABELS) as string[]).includes(String(label || '').toLowerCase());
}

/** True when `value` is one of the five kinds; used to validate the override. */
export function isHostKind(value: unknown): value is HostKind {
  return typeof value === 'string' && (HOST_KINDS as readonly string[]).includes(value);
}

/**
 * The kind a host name belongs to.
 *
 * The apex and `www.` are `public`. A known label in front of the root domain is
 * that kind. Anything else (an unknown subdomain, a Vercel preview URL, an IP)
 * is `public`, which is the least surprising answer: it serves the storefront
 * rather than 404-ing every asset.
 */
export function hostKind(host: string, domain: string = rootDomain()): HostKind {
  const name = normaliseHost(host);
  const root = normaliseHost(domain);
  if (!name) return 'public';
  if (name === root || name === `www.${root}`) return 'public';

  const suffix = `.${root}`;
  if (!name.endsWith(suffix)) return 'public';

  const label = name.slice(0, -suffix.length);
  // `accounts.localhost:3000` style: the label is the last segment.
  const last = label.split('.').pop() || '';
  if (last === HOST_LABELS.accounts) return 'accounts';
  if (last === HOST_LABELS.dash) return 'dash';
  if (last === HOST_LABELS.admin) return 'admin';
  if (last === HOST_LABELS.customer) return 'customer';
  return 'public';
}

/** `https://foodbase.ng`, `https://dash.foodbase.ng`, `http://dash.localhost:3000`. */
export function originFor(kind: HostKind, domain: string = rootDomain()): string {
  const scheme = schemeFor(domain);
  const host = kind === 'public' ? domain : `${HOST_LABELS[kind]}.${domain}`;
  return `${scheme}://${host}`;
}

/** True when the host is the `www.` form of the root domain. */
export function isWwwHost(host: string, domain: string = rootDomain()): boolean {
  return normaliseHost(host) === `www.${normaliseHost(domain)}`;
}

/** One leading slash, no duplicate slashes, no trailing slash (except the root). */
export function normalisePath(pathname: string): string {
  let path = String(pathname || '/');
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path || '/';
}

/** The host a request is really for, honouring the development override. */
export function effectiveHost(input: {
  host: string;
  domain?: string;
  isProduction: boolean;
  override?: string | null;
}): { host: string; kind: HostKind; overridden: boolean } {
  const domain = input.domain ?? rootDomain();
  if (!input.isProduction && isHostKind(input.override)) {
    const host = input.override === 'public' ? domain : `${HOST_LABELS[input.override]}.${domain}`;
    return { host, kind: input.override, overridden: true };
  }
  return { host: normaliseHost(input.host), kind: hostKind(input.host, domain), overridden: false };
}

export type RouteDecision =
  /** Render the requested path as it is. */
  | { type: 'serve' }
  /** Render a different internal path; the address bar keeps the requested one. */
  | { type: 'rewrite'; pathname: string }
  /** Send the browser somewhere else. 308 keeps the method; 307 does too. */
  | { type: 'redirect'; location: string; status: 307 | 308 }
  /** Nothing lives here. */
  | { type: 'not-found' };

const SERVE: RouteDecision = { type: 'serve' };
const NOT_FOUND: RouteDecision = { type: 'not-found' };

/** `/dashboard/orders` -> `/orders`; `/dashboard` -> `/`. */
function stripPrefix(path: string, prefix: string): string {
  if (path === prefix) return '/';
  if (path.startsWith(`${prefix}/`)) return path.slice(prefix.length) || '/';
  return path;
}

function withQuery(path: string, search: string): string {
  if (!search) return path;
  return path.includes('?') ? `${path}&${search.replace(/^\?/, '')}` : `${path}?${search.replace(/^\?/, '')}`;
}

/** Paths under `/h` are internal: they are only reachable through a rewrite. */
export function isInternalPath(pathname: string): boolean {
  const path = normalisePath(pathname);
  return path === '/h' || path.startsWith('/h/');
}

export interface ResolveInput {
  host: string;
  pathname: string;
  /** The query string, with or without the leading `?`. */
  search?: string;
  domain?: string;
  isProduction: boolean;
  /** Value of `__host` from the query or the cookie; ignored in production. */
  override?: string | null;
}

/**
 * Where a request goes: serve it, rewrite it internally, or redirect it.
 *
 * The rules, in the order they are applied:
 *
 *  - `/h/*` is internal. A request for it from outside is a 404, on every host.
 *  - www redirects to the apex, permanently.
 *  - accounts and customer rewrite everything under `/h/accounts` and
 *    `/h/customer`.
 *  - dash and admin rewrite to `/dashboard/*` and `/admin/*`, and a request that
 *    still carries the prefix is redirected to the clean path.
 *  - the apex redirects `/dashboard*`, `/admin*` and the old auth paths to the
 *    host that owns them.
 */
export function resolveRoute(input: ResolveInput): RouteDecision {
  const domain = input.domain ?? rootDomain();
  const path = normalisePath(input.pathname);
  const search = input.search ?? '';
  const { kind, host } = effectiveHost({
    host: input.host,
    domain,
    isProduction: input.isProduction,
    override: input.override ?? null,
  });

  if (isInternalPath(path)) return NOT_FOUND;

  if (kind === 'public' && isWwwHost(host, domain)) {
    return { type: 'redirect', location: `${originFor('public', domain)}${withQuery(path, search)}`, status: 308 };
  }

  if (kind === 'accounts') {
    return { type: 'rewrite', pathname: path === '/' ? '/h/accounts' : `/h/accounts${path}` };
  }

  if (kind === 'customer') {
    return { type: 'rewrite', pathname: path === '/' ? '/h/customer' : `/h/customer${path}` };
  }

  if (kind === 'dash') {
    if (path === '/dashboard' || path.startsWith('/dashboard/')) {
      const clean = stripPrefix(path, '/dashboard');
      return { type: 'redirect', location: `${originFor('dash', domain)}${withQuery(clean, search)}`, status: 308 };
    }
    return { type: 'rewrite', pathname: path === '/' ? '/dashboard' : `/dashboard${path}` };
  }

  if (kind === 'admin') {
    if (path === '/admin' || path.startsWith('/admin/')) {
      const clean = stripPrefix(path, '/admin');
      return { type: 'redirect', location: `${originFor('admin', domain)}${withQuery(clean, search)}`, status: 308 };
    }
    return { type: 'rewrite', pathname: path === '/' ? '/admin' : `/admin${path}` };
  }

  // The public host.
  if (path === '/dashboard' || path.startsWith('/dashboard/')) {
    const clean = stripPrefix(path, '/dashboard');
    return { type: 'redirect', location: `${originFor('dash', domain)}${withQuery(clean, search)}`, status: 308 };
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    const clean = stripPrefix(path, '/admin');
    return { type: 'redirect', location: `${originFor('admin', domain)}${withQuery(clean, search)}`, status: 308 };
  }

  if (path === '/login') {
    return {
      type: 'redirect',
      location: `${originFor('accounts', domain)}${withQuery('/sign-in', search)}`,
      status: 308,
    };
  }

  if (path === '/register/restaurant') {
    return {
      type: 'redirect',
      location: `${originFor('accounts', domain)}/sign-up/restaurant`,
      status: 308,
    };
  }

  // The password and verification flows moved to the accounts host. Old links in
  // inboxes and bookmarks keep working through these three redirects.
  for (const moved of ['/forgot-password', '/reset-password', '/verify-email']) {
    if (path === moved) {
      return {
        type: 'redirect',
        location: `${originFor('accounts', domain)}${withQuery(moved, search)}`,
        status: 308,
      };
    }
  }

  return SERVE;
}

/**
 * The `next` parameter is only honoured when it points inside FoodBase.
 *
 * Accepted: a path on this host (`/orders`), or an absolute http(s) URL whose
 * host is one of the five hosts (plus `localhost` and `127.0.0.1` in
 * development). Everything else, including protocol-relative `//evil.com` and
 * `https://foodbase.ng.evil.com`, is refused so sign-in cannot be turned into an
 * open redirect.
 */
export function isAllowedNextTarget(
  value: string | null | undefined,
  options: { domain?: string; isProduction?: boolean } = {},
): boolean {
  if (!value) return false;
  const target = String(value).trim();
  if (!target) return false;

  // A relative path: same host, and never a protocol-relative URL.
  if (target.startsWith('/')) {
    if (target.startsWith('//') || target.startsWith('/\\')) return false;
    return true;
  }

  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;

  const domain = options.domain ?? rootDomain();
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const host = normaliseHost(url.host);

  if (host === normaliseHost(domain) || host === `www.${normaliseHost(domain)}`) return true;
  if (host.endsWith(`.${normaliseHost(domain)}`)) {
    const label = host.slice(0, -(normaliseHost(domain).length + 1));
    if (isHostLabel(label)) return true;
  }

  if (!isProduction) {
    const bare = host.split(':')[0] || '';
    if (bare === 'localhost' || bare === '127.0.0.1' || bare.endsWith('.localhost')) return true;
  }

  return false;
}

/** The `next` value when it is safe, otherwise null. */
export function safeNextTarget(
  value: string | null | undefined,
  options: { domain?: string; isProduction?: boolean } = {},
): string | null {
  return isAllowedNextTarget(value, options) ? String(value).trim() : null;
}

/** Where each role lands after sign-in when there is no usable `next`. */
export function defaultLandingPath(role: 'admin' | 'business_owner' | 'customer', domain: string = rootDomain()): string {
  if (role === 'admin') return originFor('admin', domain);
  if (role === 'business_owner') return originFor('dash', domain);
  return `${originFor('public', domain)}/restaurants/near-me`;
}
