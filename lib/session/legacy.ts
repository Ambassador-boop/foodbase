/**
 * Legacy `auth_token` support, with a date on it.
 *
 * Before this batch a sign-in wrote a 30-day JWT into a cookie called
 * `auth_token` and nothing else. Those cookies are in people's browsers right
 * now. Rather than signing everyone out at deploy, a legacy token is accepted
 * until the date in LEGACY_TOKEN_UNTIL: on first use a real session row is
 * created and the new cookie is set, so the person never notices.
 *
 * Three hard limits:
 *
 *  1. After the cut-off date, a legacy token is rejected. No exceptions, and no
 *     fallback that keeps working because someone forgot to set the variable:
 *     an unset or unparseable date means "closed".
 *  2. An admin never gets in on a legacy token, at any date. Admin sessions get
 *     a 12-hour clock and an audit trail; a 30-day token issued by the old code
 *     has neither.
 *  3. A legacy token only ever produces a session whose active role is the role
 *     on the token, and only for a role the product still knows.
 */

export const LEGACY_COOKIE_NAME = 'auth_token';

export interface LegacyPayload {
  userId?: unknown;
  role?: unknown;
  businessId?: unknown;
  sid?: unknown;
}

/**
 * The cut-off date, or null when the variable is missing or unparseable.
 *
 * A bare date (`2026-01-29`) is read as the end of that day in UTC, which is the
 * reading a person means when they write a date in an environment variable.
 */
export function parseLegacyUntil(value: string | null | undefined): Date | null {
  const raw = (value || '').trim();
  if (!raw) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const parsed = new Date(dateOnly ? `${raw}T23:59:59.999Z` : raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

/** Whether the legacy window is still open at `now`. Closed by default. */
export function legacyWindowOpen(input: { now: Date; until: string | Date | null | undefined }): boolean {
  const until = input.until instanceof Date ? input.until : parseLegacyUntil(input.until ?? null);
  if (!until) return false;
  return input.now.getTime() < until.getTime();
}

/** A legacy payload is a verified JWT that carries no session id. */
export function isLegacyPayload(payload: LegacyPayload | null | undefined): boolean {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.sid) return false;
  return typeof payload.userId === 'string' && payload.userId.length > 0;
}

/**
 * Whether this legacy token may be exchanged for a session.
 *
 * Returns the reason when it may not, so the caller can log it without guessing.
 */
export function legacyAcceptance(input: {
  now: Date;
  until: string | Date | null | undefined;
  role: unknown;
  isActive?: boolean;
}): { ok: true; role: 'customer' | 'business_owner' } | { ok: false; reason: string } {
  if (!legacyWindowOpen({ now: input.now, until: input.until })) {
    return { ok: false, reason: 'legacy window closed' };
  }
  if (input.role === 'admin') return { ok: false, reason: 'admins never accept legacy tokens' };
  if (input.role !== 'customer' && input.role !== 'business_owner') {
    return { ok: false, reason: 'unknown role' };
  }
  if (input.isActive === false) return { ok: false, reason: 'account inactive' };
  return { ok: true, role: input.role };
}
