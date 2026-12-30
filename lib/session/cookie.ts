/**
 * The session cookie, built in one place so the options cannot drift between
 * the code that sets it and the code that clears it.
 *
 *   production   __Secure-fb_session   Secure, HttpOnly, SameSite=Lax, Path=/,
 *                                     Domain from COOKIE_DOMAIN (.foodbase.ng)
 *   development  fb_session           HttpOnly, SameSite=Lax, Path=/, no Domain
 *                                     so it works on localhost
 *
 * The Domain has to be shared: sign-in happens on accounts.foodbase.ng and the
 * cookie is read on dash, admin and my. Without it every navigation between
 * hosts would sign the person out. `__Secure-` is only legal on a Secure cookie,
 * which is why the name and the Secure flag are decided together.
 */

export const SESSION_COOKIE_PRODUCTION = '__Secure-fb_session';
export const SESSION_COOKIE_DEVELOPMENT = 'fb_session';

/** The name for this environment. */
export function sessionCookieName(isProduction: boolean): string {
  return isProduction ? SESSION_COOKIE_PRODUCTION : SESSION_COOKIE_DEVELOPMENT;
}

/** `.foodbase.ng` in production, undefined in development. */
export function sessionCookieDomain(input: {
  isProduction: boolean;
  cookieDomain?: string | null;
}): string | undefined {
  if (!input.isProduction) return undefined;
  const value = (input.cookieDomain || '').trim();
  return value || undefined;
}

/** The shape `cookies().set` accepts, spelled out so nothing imports internals. */
export interface SessionCookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax';
  path: string;
  domain?: string;
  maxAge: number;
}

export interface SessionCookieOptionsInput {
  isProduction: boolean;
  /** Seconds; the session's absolute lifetime. */
  maxAgeSeconds: number;
  cookieDomain?: string | null;
}

/** The options for a cookie that keeps someone signed in. */
export function sessionCookieOptions(input: SessionCookieOptionsInput): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: input.isProduction,
    sameSite: 'lax',
    path: '/',
    ...(sessionCookieDomain(input) ? { domain: sessionCookieDomain(input) } : {}),
    maxAge: Math.max(0, Math.floor(input.maxAgeSeconds)),
  };
}

/** The options for the same cookie, expired. Clearing must match the Domain. */
export function clearedSessionCookieOptions(input: {
  isProduction: boolean;
  cookieDomain?: string | null;
}): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: input.isProduction,
    sameSite: 'lax',
    path: '/',
    ...(sessionCookieDomain(input) ? { domain: sessionCookieDomain(input) } : {}),
    maxAge: 0,
  };
}

/**
 * A short-lived cookie for the Google OAuth handshake (state and PKCE verifier).
 * Same host rules as the session cookie, ten minutes, and gone once used.
 */
export function oauthHandshakeCookieOptions(isProduction: boolean): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 10 * 60,
  };
}
