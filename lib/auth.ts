/**
 * The compatibility layer for sign-in.
 *
 * This module used to own authentication: it signed a 30-day JWT, put it in a
 * cookie called `auth_token`, and every route called `verifyToken` to read the
 * role out of it. That is gone. Sessions live in lib/session.ts, and everything
 * here delegates to it so the callers that have not been migrated yet keep
 * working:
 *
 *  - `getCurrentUser()` is a session lookup that returns the same row shape it
 *    always did, so the ~50 routes that call it need no change.
 *  - `verifyToken()` / `verifyJWT()` take a token, resolve it to a session and
 *    return the payload shape callers expect (`userId`, `role`). A legacy token
 *    is still understood until the cut-off date, through the same path.
 *  - `hashPassword()` is bcrypt at cost 12 (lib/password.ts).
 *
 * New code should import from lib/session.ts directly.
 */

import { randomInt } from 'node:crypto';
import { getOne } from './db';
import { getSession, sessionCookie, sessionFromToken } from './session';
import { hashPassword as hashPasswordAtCost, verifyPassword as verifyAtCost } from './password';
import { cookies } from 'next/headers';

/** bcrypt cost 12. */
export async function hashPassword(password: string): Promise<string> {
  return hashPasswordAtCost(password);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return verifyAtCost(password, hash);
}

/** The raw session token from the cookie, if there is one. */
export async function getAuthCookie(): Promise<string | undefined> {
  try {
    const jar = await cookies();
    return jar.get(sessionCookie())?.value;
  } catch {
    return undefined;
  }
}

/** Expire the session cookie. Route handlers and server actions only. */
export async function clearAuthCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(sessionCookie(), '', { path: '/', maxAge: 0 });
  jar.set('auth_token', '', { path: '/', maxAge: 0 });
}

/**
 * The signed-in person, with the same shape as before.
 *
 * `role` is the session's active role, `businessId` is the owner's business, and
 * the rest of the row comes straight from `users` so a caller reading
 * `first_name` or `is_active` still finds it.
 */
export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;

  const user = await getOne('SELECT * FROM users WHERE id = $1', [session.userId]);
  if (!user) return null;

  let businessId: string | undefined;
  if (session.activeRole === 'business_owner') {
    const business = await getOne('SELECT id FROM businesses WHERE owner_id = $1 ORDER BY created_at ASC LIMIT 1', [
      session.userId,
    ]);
    businessId = business?.id;
  }

  return { ...user, role: session.activeRole, businessId, adminRole: session.adminRole, roles: session.roles };
}

export function generateOTP(): string {
  return randomInt(100000, 1000000).toString();
}

/**
 * Resolve a token to the payload the old callers expect.
 *
 * A session token becomes `{ userId, role, sid }` after the database says the
 * session is alive. A legacy token is accepted through the same window as the
 * cookie path. Anything else is null.
 */
export async function verifyJWT(token: string): Promise<Record<string, unknown> | null> {
  const session = await sessionFromToken(token);
  if (!session) return null;
  return {
    userId: session.userId,
    role: session.activeRole,
    sid: session.id,
    adminRole: session.adminRole,
    roles: session.roles,
  };
}

export const verifyToken = verifyJWT;

/**
 * The token from the request's cookies, synchronously.
 *
 * The session cookie first, then the old `auth_token`. Route code that used to
 * reach into the cookie jar itself calls this instead, so it keeps working
 * through the change and stops caring which cookie name is in use.
 */
export function tokenFromCookies(request: Request): string | undefined {
  const jar = (request as { cookies?: { get(name: string): { value?: string } | undefined } }).cookies;
  if (!jar) return undefined;
  const session = jar.get(sessionCookie())?.value;
  if (session) return session;
  return jar.get('auth_token')?.value;
}

/** The token from the Authorization header, or from the session cookie. */
export async function getTokenFromRequest(request: Request): Promise<string | null> {
  const authHeader = request.headers?.get?.('authorization');
  if (authHeader) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token) return token;
  }

  try {
    const cookieToken = await getAuthCookie();
    if (cookieToken) return cookieToken;
  } catch {
    // cookies() throws outside a request scope; there is no token then.
  }

  return null;
}
