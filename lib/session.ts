/**
 * Server sessions.
 *
 * Before this module a sign-in wrote a 30-day JWT into a cookie and the
 * middleware checked that the cookie existed. Nothing was revocable, a role
 * change took effect when the token expired, and signing out deleted a cookie
 * the server never knew about.
 *
 * Now:
 *
 *  - The cookie holds a signed token carrying only a session id (lib/session/token).
 *  - The row in `sessions` holds the SHA-256 of that token, the active role, the
 *    absolute and idle expiries, and the device it was issued to.
 *  - Every protected page and route calls `getSession()`, which validates
 *    against the database on the Node runtime. It is wrapped in React `cache`,
 *    so a page and its layout share one lookup per request.
 *  - The proxy does the cheap checks only (cookie present, host routing). It
 *    never queries the database, because it runs on the edge.
 *
 * The compatibility layer in lib/auth.ts delegates here, so the callers that
 * still use `getCurrentUser()` keep working while they are migrated.
 */

import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import type { NextResponse } from 'next/server';
import { getOne, query, rowsOf } from './db';
import { env } from './env';
import { generateId } from './utils-extended';
import { forbidden, unauthorized } from './api/response';
import { recordAudit } from './audit';
import {
  can,
  isAdminRole,
  isRole,
  permissionsForAdminRole,
  type AdminRole,
  type Permission,
  type Role,
} from './permissions';
import {
  clearedSessionCookieOptions,
  sessionCookieName,
  sessionCookieOptions,
} from './session/cookie';
import {
  LEGACY_COOKIE_NAME,
  legacyAcceptance,
} from './session/legacy';
import {
  cookieMaxAgeSeconds,
  expiryReason,
  isKnownRole,
  nextIdleExpiry,
  sessionWindows,
  shouldRefreshLastSeen,
  type ExpiryReason,
} from './session/policy';
import { hashSessionToken, hashesMatch, signSessionToken, verifySessionToken } from './session/token';

export type { ExpiryReason };

export interface SessionUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  /** users.role, kept for the code that still reads the compatibility column. */
  role: string;
  adminRole: AdminRole | null;
  isActive: boolean;
}

export interface Session {
  /** sessions.id */
  id: string;
  userId: string;
  user: SessionUser;
  /** Every role the person holds, from user_roles. */
  roles: Role[];
  /** The role they are acting as in this session. */
  activeRole: Role;
  adminRole: AdminRole | null;
  /** What the active role may do. Empty unless the active role is admin. */
  permissions: readonly Permission[];
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  idleExpiresAt: Date;
}

/** A session, or the response that refuses the request. */
export type SessionResult =
  | { ok: true; session: Session }
  | { ok: false; status: 401 | 403; response: NextResponse };

function secret(): string {
  if (!env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
  return env.JWT_SECRET;
}

function isProduction(): boolean {
  return env.isProduction;
}

export function sessionCookie(): string {
  return sessionCookieName(isProduction());
}

/* ------------------------------- reading ------------------------------- */

interface SessionRow {
  id: string;
  user_id: string;
  active_role: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  idle_expires_at: string;
  revoked_at: string | null;
  token_hash: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  legacy_role: string;
  admin_role: string | null;
  is_active: boolean | null;
  roles: string[] | null;
}

const SESSION_SELECT = `
  SELECT s.id, s.user_id, s.active_role, s.created_at, s.last_seen_at, s.expires_at,
         s.idle_expires_at, s.revoked_at, s.token_hash,
         u.email, u.first_name, u.last_name, u.role::text AS legacy_role,
         u.admin_role, u.is_active,
         COALESCE((SELECT array_agg(ur.role::text) FROM user_roles ur WHERE ur.user_id = u.id), ARRAY[]::text[]) AS roles
    FROM sessions s
    JOIN users u ON u.id = s.user_id
   WHERE s.id = $1
`;

function toSession(row: SessionRow): Session {
  const roles = (row.roles ?? []).filter((role): role is Role => isRole(role));
  if (roles.length === 0 && isRole(row.legacy_role)) roles.push(row.legacy_role);
  const activeRole: Role = isKnownRole(row.active_role) ? row.active_role : 'customer';
  const adminRole = isAdminRole(row.admin_role) ? row.admin_role : null;
  return {
    id: row.id,
    userId: row.user_id,
    user: {
      id: row.user_id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      role: row.legacy_role,
      adminRole,
      isActive: row.is_active !== false,
    },
    roles,
    activeRole,
    adminRole,
    permissions: activeRole === 'admin' ? permissionsForAdminRole(adminRole) : [],
    createdAt: new Date(row.created_at),
    lastSeenAt: new Date(row.last_seen_at),
    expiresAt: new Date(row.expires_at),
    idleExpiresAt: new Date(row.idle_expires_at),
  };
}

/** A short, human label for the device, derived from the user agent. */
export function deviceLabelFromUserAgent(userAgent: string | null | undefined): string | null {
  const ua = String(userAgent || '');
  if (!ua) return null;
  const browser =
    /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : null;
  const platform =
    /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Android/.test(ua) ? 'Android'
    : /Mac OS X/.test(ua) ? 'macOS'
    : /Windows/.test(ua) ? 'Windows'
    : /Linux/.test(ua) ? 'Linux'
    : null;
  if (browser && platform) return `${browser} on ${platform}`;
  return browser || platform || 'Unknown device';
}

function clientIpFromHeaders(requestHeaders: Headers): string | null {
  const forwarded = requestHeaders.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return requestHeaders.get('x-real-ip') || requestHeaders.get('x-vercel-forwarded-for') || null;
}

/** The token this request carries: cookie first, then Authorization: Bearer. */
async function readToken(requestHeaders: Headers): Promise<{ token: string | null; legacyCookie: string | null }> {
  let cookieToken: string | null = null;
  try {
    const jar = await cookies();
    cookieToken = jar.get(sessionCookie())?.value ?? null;
  } catch {
    cookieToken = null;
  }
  const bearer = (requestHeaders.get('authorization') || '').replace(/^Bearer\s+/i, '').trim() || null;
  const legacyCookie = requestHeaders.get('cookie')?.includes(`${LEGACY_COOKIE_NAME}=`)
    ? readCookieFromHeader(requestHeaders.get('cookie'), LEGACY_COOKIE_NAME)
    : null;
  return { token: cookieToken || bearer, legacyCookie };
}

function readCookieFromHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/**
 * Validate a session token against the database.
 *
 * Order matters: signature, then row, then the stored hash, then revocation,
 * then the clocks. A token whose hash does not match the row is treated as an
 * attacker with a valid signature but a stale id, and refused.
 */
async function loadSessionByToken(token: string): Promise<Session | null> {
  const payload = await verifySessionToken({ token, secret: secret() });
  if (!payload) return null;

  const row = (await getOne(SESSION_SELECT, [payload.sid])) as SessionRow | null;
  if (!row) return null;
  if (!hashesMatch(hashSessionToken(token), row.token_hash)) return null;
  if (row.is_active === false) return null;

  const reason = expiryReason({
    now: new Date(),
    expiresAt: row.expires_at,
    idleExpiresAt: row.idle_expires_at,
    revokedAt: row.revoked_at,
  });
  if (reason) return null;

  const session = toSession(row);

  if (shouldRefreshLastSeen({ now: new Date(), lastSeenAt: row.last_seen_at })) {
    const idle = nextIdleExpiry({
      now: new Date(),
      expiresAt: row.expires_at,
      activeRole: session.activeRole,
    });
    try {
      await query('UPDATE sessions SET last_seen_at = now(), idle_expires_at = $2 WHERE id = $1', [
        session.id,
        idle.toISOString(),
      ]);
      session.lastSeenAt = new Date();
      session.idleExpiresAt = idle;
    } catch (error) {
      // A failed touch must not sign anyone out; the next request tries again.
      console.error('[session] could not refresh last_seen_at', error);
    }
  }

  return session;
}

/**
 * Exchange an old `auth_token` for a real session.
 *
 * Only inside the window in LEGACY_TOKEN_UNTIL, never for an admin, and only
 * while the account is active. The role is read from the database, not from the
 * token: an old token could claim a role the account no longer has.
 */
async function exchangeLegacyToken(input: {
  token: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<Session | null> {
  const { jwtVerify } = await import('jose');
  let payload: Record<string, unknown> | null = null;
  try {
    const verified = await jwtVerify(input.token, new TextEncoder().encode(secret()), {
      algorithms: ['HS256'],
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!payload || payload.sid) return null;
  const userId = typeof payload.userId === 'string' ? payload.userId : '';
  if (!userId) return null;

  const user = (await getOne(
    'SELECT id, email, first_name, last_name, role::text AS role, admin_role, is_active FROM users WHERE id = $1',
    [userId],
  )) as
    | { id: string; email: string; first_name: string | null; last_name: string | null; role: string; admin_role: string | null; is_active: boolean | null }
    | null;
  if (!user) return null;

  const acceptance = legacyAcceptance({
    now: new Date(),
    until: env.LEGACY_TOKEN_UNTIL ?? null,
    role: user.role,
    isActive: user.is_active !== false,
  });
  if (!acceptance.ok) return null;

  const created = await createSession({
    userId: user.id,
    activeRole: acceptance.role,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  try {
    await applySessionCookie(created.token, created.session.activeRole);
  } catch {
    // A server component cannot set a cookie. The proxy bridges those through
    // /api/auth/legacy-bridge, so the session still exists and still works.
  }

  await recordAudit({
    actorUserId: user.id,
    actorRole: acceptance.role,
    action: 'auth.legacy_session_created',
    targetType: 'user',
    targetId: user.id,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return created.session;
}

/**
 * The session for this request, or null.
 *
 * Cached per request: a layout, a page and any helper they call share one
 * database round trip.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  let requestHeaders: Headers;
  try {
    requestHeaders = await headers();
  } catch {
    return null;
  }

  const { token, legacyCookie } = await readToken(requestHeaders);
  const ip = clientIpFromHeaders(requestHeaders);
  const userAgent = requestHeaders.get('user-agent');

  if (token) {
    const session = await loadSessionByToken(token);
    if (session) return session;
    // A cookie that is present but invalid is not a reason to try a legacy
    // token: it means the session was revoked or expired.
    if (!legacyCookie) return null;
  }

  if (legacyCookie) return exchangeLegacyToken({ token: legacyCookie, ip, userAgent });

  return null;
});

/**
 * Resolve a bare token to a session, outside a request.
 *
 * Used by the compatibility layer in lib/auth.ts, which is handed a token by
 * route code that still reads the Authorization header itself. A legacy token is
 * exchanged here too, so an old Median build keeps working until the cut-off.
 */
export async function sessionFromToken(token: string): Promise<Session | null> {
  const session = await loadSessionByToken(token);
  if (session) return session;
  return exchangeLegacyToken({ token, ip: null, userAgent: null });
}

/* ------------------------------- writing ------------------------------- */

export interface CreateSessionInput {
  userId: string;
  activeRole: Role;
  ip?: string | null;
  userAgent?: string | null;
  deviceLabel?: string | null;
}

/** Create the row and the token. Does not set a cookie. */
export async function createSession(input: CreateSessionInput): Promise<{ session: Session; token: string }> {
  const now = new Date();
  const sid = generateId('sess');
  const token = await signSessionToken({ sid, secret: secret(), issuedAt: now });
  const windows = sessionWindows(input.activeRole, now);

  await query(
    `INSERT INTO sessions (id, user_id, token_hash, active_role, created_at, last_seen_at, expires_at, idle_expires_at, ip, user_agent, device_label)
     VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8, $9, $10)`,
    [
      sid,
      input.userId,
      hashSessionToken(token),
      input.activeRole,
      now.toISOString(),
      windows.expiresAt.toISOString(),
      windows.idleExpiresAt.toISOString(),
      input.ip ?? null,
      input.userAgent ? String(input.userAgent).slice(0, 400) : null,
      input.deviceLabel ?? deviceLabelFromUserAgent(input.userAgent),
    ],
  );

  const row = (await getOne(SESSION_SELECT, [sid])) as SessionRow | null;
  if (!row) throw new Error('The session was created but could not be read back');
  return { session: toSession(row), token };
}

/** Set the session cookie. Only legal in a route handler or a server action. */
export async function applySessionCookie(token: string, activeRole: Role): Promise<void> {
  const jar = await cookies();
  jar.set(
    sessionCookie(),
    token,
    sessionCookieOptions({
      isProduction: isProduction(),
      maxAgeSeconds: cookieMaxAgeSeconds(activeRole),
      cookieDomain: env.COOKIE_DOMAIN ?? null,
    }),
  );
}

/** Expire the session cookie. Only legal in a route handler or a server action. */
export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(
    sessionCookie(),
    '',
    clearedSessionCookieOptions({
      isProduction: isProduction(),
      cookieDomain: env.COOKIE_DOMAIN ?? null,
    }),
  );
  // The legacy cookie is cleared too, so an old token cannot sign the person
  // back in after they deliberately signed out.
  jar.set(LEGACY_COOKIE_NAME, '', { path: '/', maxAge: 0 });
}

/** Revoke one session. */
export async function revokeSession(sessionId: string, reason = 'signed_out'): Promise<void> {
  await query('UPDATE sessions SET revoked_at = now(), revoked_reason = $2 WHERE id = $1 AND revoked_at IS NULL', [
    sessionId,
    reason,
  ]);
}

/** Revoke every session for a person, optionally sparing the current one. */
export async function revokeOtherSessions(
  userId: string,
  options: { exceptSessionId?: string | null; reason?: string } = {},
): Promise<number> {
  const reason = options.reason ?? 'signed_out_elsewhere';
  const raw = await query(
    `UPDATE sessions
        SET revoked_at = now(), revoked_reason = $3
      WHERE user_id = $1 AND revoked_at IS NULL AND ($2::text IS NULL OR id <> $2)
      RETURNING id`,
    [userId, options.exceptSessionId ?? null, reason],
  );
  return rowsOf<{ id: string }>(raw).length;
}

/** Change which role a session is acting as. The role must be one they hold. */
export async function setActiveRole(sessionId: string, userId: string, role: Role): Promise<boolean> {
  const held = await getOne('SELECT 1 AS ok FROM user_roles WHERE user_id = $1 AND role = $2', [userId, role]);
  if (!held) return false;
  const now = new Date();
  const row = (await getOne('SELECT expires_at FROM sessions WHERE id = $1 AND user_id = $2', [sessionId, userId])) as
    | { expires_at: string }
    | null;
  if (!row) return false;
  const idle = nextIdleExpiry({ now, expiresAt: row.expires_at, activeRole: role });
  await query('UPDATE sessions SET active_role = $2, idle_expires_at = $3, last_seen_at = now() WHERE id = $1', [
    sessionId,
    role,
    idle.toISOString(),
  ]);
  return true;
}

export interface SessionSummary {
  id: string;
  current: boolean;
  deviceLabel: string | null;
  ip: string | null;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  activeRole: string;
}

/** The signed-in person's sessions, newest first. Never returns the token hash. */
export async function listSessions(userId: string, currentSessionId?: string | null): Promise<SessionSummary[]> {
  const raw = await query(
    `SELECT id, active_role, created_at, last_seen_at, expires_at, ip, device_label
       FROM sessions
      WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() AND idle_expires_at > now()
      ORDER BY last_seen_at DESC
      LIMIT 50`,
    [userId],
  );
  return rowsOf<{
    id: string;
    active_role: string;
    created_at: string;
    last_seen_at: string;
    expires_at: string;
    ip: string | null;
    device_label: string | null;
  }>(raw).map((row) => ({
    id: row.id,
    current: row.id === currentSessionId,
    deviceLabel: row.device_label,
    ip: row.ip,
    createdAt: new Date(row.created_at),
    lastSeenAt: new Date(row.last_seen_at),
    expiresAt: new Date(row.expires_at),
    activeRole: row.active_role,
  }));
}

/* ------------------------------ guards ------------------------------ */

/**
 * A session, or a 401 in the standard envelope.
 *
 * Route handlers return the response; pages usually redirect instead, which is
 * why `getSession()` is exported too.
 */
export async function requireSession(): Promise<SessionResult> {
  const session = await getSession();
  if (!session) {
    return { ok: false, status: 401, response: unauthorized('Please sign in again.') };
  }
  return { ok: true, session };
}

/** A session acting as `role`, or a 403. */
export async function requireRole(role: Role): Promise<SessionResult> {
  const result = await requireSession();
  if (!result.ok) return result;
  if (result.session.activeRole !== role) {
    return { ok: false, status: 403, response: forbidden('You are signed in as a different role.') };
  }
  return result;
}

/**
 * A session that holds `permission`, or a 401/403.
 *
 * This is the check every admin route and page calls. It is the real gate; the
 * hidden navigation items are cosmetic.
 */
export async function requirePermission(permission: Permission): Promise<SessionResult> {
  const result = await requireSession();
  if (!result.ok) return result;
  const session = result.session;
  if (session.activeRole !== 'admin') {
    return { ok: false, status: 403, response: forbidden('You do not have access to this.') };
  }
  if (!can(session.adminRole, permission)) {
    return { ok: false, status: 403, response: forbidden('You do not have access to this.') };
  }
  return result;
}

/** The same check without building a response, for pages and navigation. */
export function sessionCan(session: Session | null, permission: Permission): boolean {
  if (!session || session.activeRole !== 'admin') return false;
  return can(session.adminRole, permission);
}
