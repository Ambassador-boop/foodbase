import { describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE_DEVELOPMENT,
  SESSION_COOKIE_PRODUCTION,
  clearedSessionCookieOptions,
  oauthHandshakeCookieOptions,
  sessionCookieDomain,
  sessionCookieName,
  sessionCookieOptions,
} from '@/lib/session/cookie';

/**
 * The cookie options builder.
 *
 * Every attribute here is a security decision, so each one is asserted by name
 * rather than by comparing whole objects: a diff on an object hides which
 * attribute changed, and the attribute is what matters.
 */

describe('the cookie name', () => {
  it('uses the __Secure- prefix in production', () => {
    expect(sessionCookieName(true)).toBe('__Secure-fb_session');
    expect(SESSION_COOKIE_PRODUCTION).toBe('__Secure-fb_session');
  });

  it('drops the prefix in development, where it is http', () => {
    // A __Secure- cookie is only accepted over https, so localhost cannot use it.
    expect(sessionCookieName(false)).toBe('fb_session');
    expect(SESSION_COOKIE_DEVELOPMENT).toBe('fb_session');
  });
});

describe('the Domain attribute', () => {
  it('is the configured domain in production', () => {
    expect(sessionCookieDomain({ isProduction: true, cookieDomain: '.foodbase.ng' })).toBe('.foodbase.ng');
  });

  it('is unset in production when the variable is missing, so the cookie stays on one host', () => {
    expect(sessionCookieDomain({ isProduction: true, cookieDomain: null })).toBeUndefined();
    expect(sessionCookieDomain({ isProduction: true, cookieDomain: '   ' })).toBeUndefined();
  });

  it('is always unset in development, so localhost works', () => {
    expect(sessionCookieDomain({ isProduction: false, cookieDomain: '.foodbase.ng' })).toBeUndefined();
  });
});

describe('the session cookie options', () => {
  const production = sessionCookieOptions({
    isProduction: true,
    maxAgeSeconds: 30 * 24 * 60 * 60,
    cookieDomain: '.foodbase.ng',
  });

  it('is HttpOnly, so script cannot read the token', () => {
    expect(production.httpOnly).toBe(true);
  });

  it('is Secure in production', () => {
    expect(production.secure).toBe(true);
  });

  it('is SameSite=Lax, which survives a return from Google', () => {
    expect(production.sameSite).toBe('lax');
  });

  it('is scoped to the whole site', () => {
    expect(production.path).toBe('/');
  });

  it('carries the configured Domain', () => {
    expect(production.domain).toBe('.foodbase.ng');
  });

  it('has the absolute lifetime as Max-Age', () => {
    expect(production.maxAge).toBe(30 * 24 * 60 * 60);
  });

  it('omits Domain entirely in development rather than setting it empty', () => {
    const dev = sessionCookieOptions({ isProduction: false, maxAgeSeconds: 3600 });
    expect(dev.secure).toBe(false);
    expect(dev.httpOnly).toBe(true);
    expect('domain' in dev).toBe(false);
  });

  it('rounds a fractional Max-Age down and never goes negative', () => {
    expect(sessionCookieOptions({ isProduction: true, maxAgeSeconds: 10.9 }).maxAge).toBe(10);
    expect(sessionCookieOptions({ isProduction: true, maxAgeSeconds: -5 }).maxAge).toBe(0);
  });
});

describe('clearing the cookie', () => {
  it('expires it with the same Domain, or the browser keeps the old one', () => {
    const cleared = clearedSessionCookieOptions({ isProduction: true, cookieDomain: '.foodbase.ng' });
    const set = sessionCookieOptions({ isProduction: true, maxAgeSeconds: 100, cookieDomain: '.foodbase.ng' });
    expect(cleared.maxAge).toBe(0);
    expect(cleared.domain).toBe(set.domain);
    expect(cleared.path).toBe(set.path);
    expect(cleared.httpOnly).toBe(true);
    expect(cleared.secure).toBe(true);
    expect(cleared.sameSite).toBe('lax');
  });
});

describe('the Google handshake cookie', () => {
  it('is short-lived, HttpOnly and scoped like the session cookie', () => {
    const options = oauthHandshakeCookieOptions(true);
    expect(options.maxAge).toBe(600);
    expect(options.httpOnly).toBe(true);
    expect(options.secure).toBe(true);
    expect(options.sameSite).toBe('lax');
    expect(options.path).toBe('/');
  });

  it('is not Secure on localhost', () => {
    expect(oauthHandshakeCookieOptions(false).secure).toBe(false);
  });
});
