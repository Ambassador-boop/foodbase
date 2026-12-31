import { isHostLabel } from '@/lib/hosts';
import { describe, expect, it } from 'vitest';
import {
  defaultLandingPath,
  effectiveHost,
  hostKind,
  isAllowedNextTarget,
  isInternalPath,
  normaliseHost,
  normalisePath,
  originFor,
  resolveRoute,
  safeNextTarget,
} from '@/lib/hosts';

/**
 * The host-and-path resolver.
 *
 * Every case below is a request the proxy will actually see, written as
 * `host + path -> decision`, so the rules can be read as a table. The domain is
 * passed explicitly rather than read from the environment: a test that depends
 * on NEXT_PUBLIC_ROOT_DOMAIN passes on one machine and fails on the next.
 */

const DOMAIN = 'foodbase.ng';

function at(host: string, pathname: string, search = '') {
  return resolveRoute({ host, pathname, search, domain: DOMAIN, isProduction: true });
}

describe('hostKind', () => {
  it('maps each of the five hosts', () => {
    expect(hostKind('foodbase.ng', DOMAIN)).toBe('public');
    expect(hostKind('accounts.foodbase.ng', DOMAIN)).toBe('accounts');
    expect(hostKind('dash.foodbase.ng', DOMAIN)).toBe('dash');
    expect(hostKind('admin.foodbase.ng', DOMAIN)).toBe('admin');
    expect(hostKind('app.foodbase.ng', DOMAIN)).toBe('customer');
  });

  it('treats www and the apex as the public site', () => {
    expect(hostKind('www.foodbase.ng', DOMAIN)).toBe('public');
  });

  it('is case and port insensitive', () => {
    expect(hostKind('DASH.FoodBase.NG', DOMAIN)).toBe('dash');
    expect(hostKind('dash.foodbase.ng:443', DOMAIN)).toBe('dash');
  });

  it('treats an unknown subdomain as the public site, never as dash or admin', () => {
    expect(hostKind('something.foodbase.ng', DOMAIN)).toBe('public');
    expect(hostKind('admin.foodbase.ng.evil.com', DOMAIN)).toBe('public');
    expect(hostKind('notfoodbase.ng', DOMAIN)).toBe('public');
  });

  it('works on localhost with the development root domain', () => {
    expect(hostKind('localhost:3000', 'localhost:3000')).toBe('public');
    expect(hostKind('accounts.localhost:3000', 'localhost:3000')).toBe('accounts');
    expect(hostKind('admin.localhost:3000', 'localhost:3000')).toBe('admin');
  });
});

describe('normaliseHost and normalisePath', () => {
  it('lowercases and strips a default port', () => {
    expect(normaliseHost('Dash.FoodBase.NG:443')).toBe('dash.foodbase.ng');
    expect(normaliseHost('localhost:3000')).toBe('localhost:3000');
  });

  it('collapses duplicate slashes and drops a trailing one', () => {
    expect(normalisePath('//orders//1/')).toBe('/orders/1');
    expect(normalisePath('')).toBe('/');
    expect(normalisePath('/')).toBe('/');
    expect(normalisePath('orders')).toBe('/orders');
  });
});

describe('isHostLabel', () => {
  it('knows the four subdomains the app serves, by label', () => {
    for (const label of ['accounts', 'dash', 'admin', 'app']) expect(isHostLabel(label)).toBe(true);
  });

  it('refuses the retired label and anything unknown', () => {
    // The CSRF origin check and the redirect allow-list both go through this,
    // which is why `app` must be here and `my` must not.
    expect(isHostLabel('my')).toBe(false);
    expect(isHostLabel('www')).toBe(false);
    expect(isHostLabel('evil')).toBe(false);
    expect(isHostLabel('')).toBe(false);
  });
});

describe('originFor', () => {
  it('builds the https origin of each host', () => {
    expect(originFor('public', DOMAIN)).toBe('https://foodbase.ng');
    expect(originFor('dash', DOMAIN)).toBe('https://dash.foodbase.ng');
    expect(originFor('admin', DOMAIN)).toBe('https://admin.foodbase.ng');
    expect(originFor('accounts', DOMAIN)).toBe('https://accounts.foodbase.ng');
    expect(originFor('customer', DOMAIN)).toBe('https://app.foodbase.ng');
  });

  it('uses http on localhost', () => {
    expect(originFor('accounts', 'localhost:3000')).toBe('http://accounts.localhost:3000');
  });
});

describe('the public host', () => {
  it('serves the storefront', () => {
    expect(at('foodbase.ng', '/')).toEqual({ type: 'serve' });
    expect(at('foodbase.ng', '/mama-chops')).toEqual({ type: 'serve' });
    expect(at('foodbase.ng', '/restaurants/near-me')).toEqual({ type: 'serve' });
    expect(at('foodbase.ng', '/payment-success')).toEqual({ type: 'serve' });
  });

  it('keeps the payment webhook and callback exactly where they are', () => {
    expect(at('foodbase.ng', '/api/payments/webhook')).toEqual({ type: 'serve' });
    expect(at('foodbase.ng', '/payment-success')).toEqual({ type: 'serve' });
  });

  it('redirects /dashboard to the dash host, permanently, keeping path and query', () => {
    expect(at('foodbase.ng', '/dashboard')).toEqual({
      type: 'redirect',
      location: 'https://dash.foodbase.ng/',
      status: 308,
    });
    expect(at('foodbase.ng', '/dashboard/orders', '?page=2')).toEqual({
      type: 'redirect',
      location: 'https://dash.foodbase.ng/orders?page=2',
      status: 308,
    });
  });

  it('redirects /admin to the admin host, permanently', () => {
    expect(at('foodbase.ng', '/admin/users', '?q=ada')).toEqual({
      type: 'redirect',
      location: 'https://admin.foodbase.ng/users?q=ada',
      status: 308,
    });
  });

  it('redirects the old sign-in and registration addresses', () => {
    expect(at('foodbase.ng', '/login', '?next=%2Forders')).toEqual({
      type: 'redirect',
      location: 'https://accounts.foodbase.ng/sign-in?next=%2Forders',
      status: 308,
    });
    expect(at('foodbase.ng', '/register/restaurant')).toEqual({
      type: 'redirect',
      location: 'https://accounts.foodbase.ng/sign-up/restaurant',
      status: 308,
    });
  });
});

describe('www', () => {
  it('redirects to the apex permanently, keeping path and query', () => {
    expect(at('www.foodbase.ng', '/pricing')).toEqual({
      type: 'redirect',
      location: 'https://foodbase.ng/pricing',
      status: 308,
    });
    expect(at('www.foodbase.ng', '/', '?a=1')).toEqual({
      type: 'redirect',
      location: 'https://foodbase.ng/?a=1',
      status: 308,
    });
  });
});

describe('the dash host', () => {
  it('rewrites / to the dashboard and /x to /dashboard/x', () => {
    expect(at('dash.foodbase.ng', '/')).toEqual({ type: 'rewrite', pathname: '/dashboard' });
    expect(at('dash.foodbase.ng', '/orders')).toEqual({ type: 'rewrite', pathname: '/dashboard/orders' });
    expect(at('dash.foodbase.ng', '/finance/withdraw')).toEqual({
      type: 'rewrite',
      pathname: '/dashboard/finance/withdraw',
    });
  });

  it('redirects a path that still carries the prefix to the clean one', () => {
    expect(at('dash.foodbase.ng', '/dashboard')).toEqual({
      type: 'redirect',
      location: 'https://dash.foodbase.ng/',
      status: 308,
    });
    expect(at('dash.foodbase.ng', '/dashboard/orders', '?page=2')).toEqual({
      type: 'redirect',
      location: 'https://dash.foodbase.ng/orders?page=2',
      status: 308,
    });
  });
});

describe('the admin host', () => {
  it('rewrites /x to /admin/x', () => {
    expect(at('admin.foodbase.ng', '/')).toEqual({ type: 'rewrite', pathname: '/admin' });
    expect(at('admin.foodbase.ng', '/users')).toEqual({ type: 'rewrite', pathname: '/admin/users' });
    expect(at('admin.foodbase.ng', '/businesses/registrations')).toEqual({
      type: 'rewrite',
      pathname: '/admin/businesses/registrations',
    });
  });

  it('redirects a path that still carries the prefix to the clean one', () => {
    expect(at('admin.foodbase.ng', '/admin/users')).toEqual({
      type: 'redirect',
      location: 'https://admin.foodbase.ng/users',
      status: 308,
    });
  });
});

describe('the accounts and customer hosts', () => {
  it('rewrites accounts paths under /h/accounts', () => {
    expect(at('accounts.foodbase.ng', '/sign-in')).toEqual({ type: 'rewrite', pathname: '/h/accounts/sign-in' });
    expect(at('accounts.foodbase.ng', '/')).toEqual({ type: 'rewrite', pathname: '/h/accounts' });
    expect(at('accounts.foodbase.ng', '/security')).toEqual({ type: 'rewrite', pathname: '/h/accounts/security' });
  });

  it('rewrites app paths under /h/customer', () => {
    expect(at('app.foodbase.ng', '/')).toEqual({ type: 'rewrite', pathname: '/h/customer' });
    expect(at('app.foodbase.ng', '/orders')).toEqual({ type: 'rewrite', pathname: '/h/customer/orders' });
  });

  it('does not send accounts or app requests anywhere else', () => {
    expect(at('accounts.foodbase.ng', '/sign-in').type).toBe('rewrite');
    expect(at('app.foodbase.ng', '/').type).toBe('rewrite');
  });
});

describe('/h is internal', () => {
  it('is a 404 on every host except through a rewrite', () => {
    for (const host of ['foodbase.ng', 'dash.foodbase.ng', 'admin.foodbase.ng', 'accounts.foodbase.ng', 'app.foodbase.ng']) {
      expect(at(host, '/h/accounts/sign-in')).toEqual({ type: 'not-found' });
      expect(at(host, '/h')).toEqual({ type: 'not-found' });
    }
  });

  it('recognises the internal prefix', () => {
    expect(isInternalPath('/h/accounts')).toBe(true);
    expect(isInternalPath('/h')).toBe(true);
    expect(isInternalPath('/help')).toBe(false);
  });
});

describe('the development override', () => {
  it('selects a host from __host when not in production', () => {
    expect(
      effectiveHost({ host: 'preview-abc.vercel.app', domain: DOMAIN, isProduction: false, override: 'dash' }),
    ).toEqual({ host: `dash.${DOMAIN}`, kind: 'dash', overridden: true });
    expect(
      effectiveHost({ host: 'preview-abc.vercel.app', domain: DOMAIN, isProduction: false, override: 'admin' }).kind,
    ).toBe('admin');
  });

  it('ignores the override in production', () => {
    expect(
      effectiveHost({ host: 'dash.foodbase.ng', domain: DOMAIN, isProduction: true, override: 'admin' }),
    ).toEqual({ host: 'dash.foodbase.ng', kind: 'dash', overridden: false });
  });

  it('selects the customer host with __host=customer, not my', () => {
    expect(
      effectiveHost({ host: 'preview-abc.vercel.app', domain: DOMAIN, isProduction: false, override: 'customer' }),
    ).toEqual({ host: `app.${DOMAIN}`, kind: 'customer', overridden: true });
    expect(
      effectiveHost({ host: 'preview-abc.vercel.app', domain: DOMAIN, isProduction: false, override: 'my' }).kind,
    ).toBe('public');
  });

  it('ignores an override that is not a host', () => {
    expect(
      effectiveHost({ host: 'preview-abc.vercel.app', domain: DOMAIN, isProduction: false, override: 'evil' }).kind,
    ).toBe('public');
  });
});

describe('the redirect allow-list', () => {
  const production = { domain: DOMAIN, isProduction: true };

  it('accepts a path on this host', () => {
    expect(isAllowedNextTarget('/orders', production)).toBe(true);
    expect(isAllowedNextTarget('/orders?page=2', production)).toBe(true);
    expect(isAllowedNextTarget('/', production)).toBe(true);
  });

  it('accepts an absolute URL on each of the five hosts', () => {
    for (const host of [
      'foodbase.ng',
      'accounts.foodbase.ng',
      'dash.foodbase.ng',
      'admin.foodbase.ng',
      'app.foodbase.ng',
      'www.foodbase.ng',
    ]) {
      expect(isAllowedNextTarget(`https://${host}/orders`, production)).toBe(true);
    }
  });

  it('refuses the retired my.foodbase.ng host', () => {
    // The customer host moved to app.foodbase.ng. A stale `next` value pointing
    // at the old name must not be honoured, or a link kept from before the move
    // would send the browser to a host that no longer exists.
    expect(isAllowedNextTarget('https://my.foodbase.ng/orders', production)).toBe(false);
    expect(isAllowedNextTarget('https://my.foodbase.ng', production)).toBe(false);
    expect(safeNextTarget('https://my.foodbase.ng/orders', production)).toBeNull();
    // And `my` is not a host kind any more, so it cannot be selected either.
    expect(hostKind('my.foodbase.ng', DOMAIN)).toBe('public');
  });

  it('refuses another site', () => {
    expect(isAllowedNextTarget('https://evil.com', production)).toBe(false);
    expect(isAllowedNextTarget('https://foodbase.ng.evil.com', production)).toBe(false);
    expect(isAllowedNextTarget('https://evil.com/foodbase.ng', production)).toBe(false);
  });

  it('refuses a protocol-relative URL, which would leave the host', () => {
    expect(isAllowedNextTarget('//evil.com', production)).toBe(false);
    expect(isAllowedNextTarget('/\\evil.com', production)).toBe(false);
  });

  it('refuses a scheme that is not http or https', () => {
    expect(isAllowedNextTarget('javascript:alert(1)', production)).toBe(false);
    expect(isAllowedNextTarget('data:text/html,hi', production)).toBe(false);
  });

  it('refuses an empty or malformed value', () => {
    expect(isAllowedNextTarget('', production)).toBe(false);
    expect(isAllowedNextTarget(null, production)).toBe(false);
    expect(isAllowedNextTarget('not a url', production)).toBe(false);
  });

  it('allows localhost only in development', () => {
    expect(isAllowedNextTarget('http://localhost:3000/orders', { domain: DOMAIN, isProduction: false })).toBe(true);
    expect(isAllowedNextTarget('http://accounts.localhost:3000/sign-in', { domain: DOMAIN, isProduction: false })).toBe(
      true,
    );
    expect(isAllowedNextTarget('http://localhost:3000/orders', production)).toBe(false);
  });

  it('returns the value when it is safe and null when it is not', () => {
    expect(safeNextTarget('/orders', production)).toBe('/orders');
    expect(safeNextTarget('https://evil.com', production)).toBeNull();
  });
});

describe('defaultLandingPath', () => {
  it('sends each role to its own host', () => {
    expect(defaultLandingPath('admin', DOMAIN)).toBe('https://admin.foodbase.ng');
    expect(defaultLandingPath('business_owner', DOMAIN)).toBe('https://dash.foodbase.ng');
    expect(defaultLandingPath('customer', DOMAIN)).toBe('https://foodbase.ng/restaurants/near-me');
  });
});
