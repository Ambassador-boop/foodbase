/**
 * Session lifetimes, as arithmetic.
 *
 * Pure functions only: no database, no clock, no environment. `now` is always
 * passed in, which is what makes the expiry rules testable without waiting.
 *
 * The rules:
 *
 *   customer, business_owner   30 days absolute, 14 days idle
 *   admin staff                12 hours absolute, 2 hours idle
 *
 * "Absolute" is measured from sign-in and never moves. "Idle" is measured from
 * the last request and moves forward as the session is used, but never past the
 * absolute expiry.
 */

import type { Role } from '@/lib/permissions';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface SessionLifetime {
  absoluteMs: number;
  idleMs: number;
}

export const CUSTOMER_LIFETIME: SessionLifetime = { absoluteMs: 30 * DAY, idleMs: 14 * DAY };
export const ADMIN_LIFETIME: SessionLifetime = { absoluteMs: 12 * HOUR, idleMs: 2 * HOUR };

/** `last_seen_at` is written at most once per this interval. */
export const LAST_SEEN_REFRESH_MS = 5 * MINUTE;

/**
 * The lifetime for an active role. Anything that is not an admin gets the
 * customer lifetime: a role the product does not know must not be handed a
 * longer window than a customer.
 */
export function lifetimeForRole(activeRole: string): SessionLifetime {
  return activeRole === 'admin' ? ADMIN_LIFETIME : CUSTOMER_LIFETIME;
}

/** True for the three roles the product knows. */
export function isKnownRole(value: unknown): value is Role {
  return value === 'customer' || value === 'business_owner' || value === 'admin';
}

export interface SessionWindows {
  expiresAt: Date;
  idleExpiresAt: Date;
}

/** Both windows for a session created at `now`. */
export function sessionWindows(activeRole: string, now: Date = new Date()): SessionWindows {
  const lifetime = lifetimeForRole(activeRole);
  return {
    expiresAt: new Date(now.getTime() + lifetime.absoluteMs),
    idleExpiresAt: new Date(now.getTime() + lifetime.idleMs),
  };
}

export type ExpiryReason = 'revoked' | 'absolute' | 'idle';

export interface ExpiryInput {
  now: Date;
  expiresAt: Date | string;
  idleExpiresAt: Date | string;
  revokedAt?: Date | string | null;
}

function time(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Why a session is no longer valid, or null when it still is.
 *
 * Revocation wins over the clocks: a revoked session is revoked, whatever the
 * dates say. The two clocks are checked independently, and an unparseable date
 * counts as expired (fail closed).
 */
export function expiryReason(input: ExpiryInput): ExpiryReason | null {
  if (input.revokedAt) return 'revoked';
  const now = input.now.getTime();
  const absolute = time(input.expiresAt);
  const idle = time(input.idleExpiresAt);
  if (Number.isNaN(absolute) || Number.isNaN(idle)) return 'absolute';
  if (now >= absolute) return 'absolute';
  if (now >= idle) return 'idle';
  return null;
}

export function isSessionExpired(input: ExpiryInput): boolean {
  return expiryReason(input) !== null;
}

/**
 * The new idle expiry after a request, capped by the absolute expiry.
 *
 * Refreshing never extends a session past `expires_at`, so a customer who keeps
 * working for 29 days still signs out on day 30.
 */
export function nextIdleExpiry(input: {
  now: Date;
  expiresAt: Date | string;
  activeRole: string;
}): Date {
  const lifetime = lifetimeForRole(input.activeRole);
  const proposed = input.now.getTime() + lifetime.idleMs;
  const absolute = time(input.expiresAt);
  return new Date(Number.isNaN(absolute) ? proposed : Math.min(proposed, absolute));
}

/** Whether `last_seen_at` is stale enough to be written again. */
export function shouldRefreshLastSeen(input: { now: Date; lastSeenAt: Date | string }): boolean {
  const last = time(input.lastSeenAt);
  if (Number.isNaN(last)) return true;
  return input.now.getTime() - last >= LAST_SEEN_REFRESH_MS;
}

/** The absolute lifetime in seconds, for the cookie's Max-Age. */
export function cookieMaxAgeSeconds(activeRole: string): number {
  return Math.floor(lifetimeForRole(activeRole).absoluteMs / 1000);
}
