import { describe, expect, it } from 'vitest';
import {
  ADMIN_LIFETIME,
  CUSTOMER_LIFETIME,
  LAST_SEEN_REFRESH_MS,
  cookieMaxAgeSeconds,
  expiryReason,
  isSessionExpired,
  lifetimeForRole,
  nextIdleExpiry,
  sessionWindows,
  shouldRefreshLastSeen,
} from '@/lib/session/policy';

/**
 * Session expiry, idle and absolute, per role.
 *
 * The clock is always passed in, so these run instantly and cannot flake at a
 * minute boundary. The cases are the ones that decide whether somebody is still
 * signed in: just before and just after each window, a session that keeps being
 * used, and the absolute cap that no amount of activity can move.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const SIGNED_IN = new Date('2026-12-30T09:00:00.000Z');
const at = (offsetMs: number) => new Date(SIGNED_IN.getTime() + offsetMs);

describe('the lifetimes', () => {
  it('are 30 days absolute and 14 days idle for a customer', () => {
    expect(CUSTOMER_LIFETIME.absoluteMs).toBe(30 * DAY);
    expect(CUSTOMER_LIFETIME.idleMs).toBe(14 * DAY);
  });

  it('are 12 hours absolute and 2 hours idle for admin staff', () => {
    expect(ADMIN_LIFETIME.absoluteMs).toBe(12 * HOUR);
    expect(ADMIN_LIFETIME.idleMs).toBe(2 * HOUR);
  });

  it('pick the right one per role', () => {
    expect(lifetimeForRole('customer')).toEqual(CUSTOMER_LIFETIME);
    expect(lifetimeForRole('business_owner')).toEqual(CUSTOMER_LIFETIME);
    expect(lifetimeForRole('admin')).toEqual(ADMIN_LIFETIME);
  });

  it('give an unknown role the customer lifetime, never a longer one', () => {
    expect(lifetimeForRole('superuser')).toEqual(CUSTOMER_LIFETIME);
    expect(lifetimeForRole('')).toEqual(CUSTOMER_LIFETIME);
  });

  it('refresh last_seen_at at most once every five minutes', () => {
    expect(LAST_SEEN_REFRESH_MS).toBe(5 * MINUTE);
  });
});

describe('the windows created at sign-in', () => {
  it('are correct for a customer', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(windows.expiresAt.toISOString()).toBe(at(30 * DAY).toISOString());
    expect(windows.idleExpiresAt.toISOString()).toBe(at(14 * DAY).toISOString());
  });

  it('are correct for admin staff', () => {
    const windows = sessionWindows('admin', SIGNED_IN);
    expect(windows.expiresAt.toISOString()).toBe(at(12 * HOUR).toISOString());
    expect(windows.idleExpiresAt.toISOString()).toBe(at(2 * HOUR).toISOString());
  });
});

describe('the absolute window', () => {
  it('keeps an active customer session alive a second before 30 days', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    const now = at(30 * DAY - 1000);
    // Activity keeps the idle window open; only the absolute one can end it now.
    expect(expiryReason({ now, expiresAt: windows.expiresAt, idleExpiresAt: windows.expiresAt })).toBeNull();
    expect(isSessionExpired({ now, expiresAt: windows.expiresAt, idleExpiresAt: windows.expiresAt })).toBe(false);
  });

  it('ends a customer session that has been quiet for 14 days even though 30 are left', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(expiryReason({ now: at(15 * DAY), ...windows })).toBe('idle');
  });

  it('ends a customer session at exactly 30 days', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(expiryReason({ now: at(30 * DAY), ...windows })).toBe('absolute');
  });

  it('ends an admin session at exactly 12 hours', () => {
    const windows = sessionWindows('admin', SIGNED_IN);
    // Even with the idle window kept open by activity all day.
    expect(expiryReason({ now: at(12 * HOUR), expiresAt: windows.expiresAt, idleExpiresAt: windows.expiresAt })).toBe(
      'absolute',
    );
  });

  it('is not extended by activity', () => {
    // A customer who works every day for 30 days still signs out on day 30: the
    // idle window moves, the absolute one does not.
    const windows = sessionWindows('customer', SIGNED_IN);
    let idle = windows.idleExpiresAt;
    for (let day = 1; day <= 29; day += 1) {
      const now = at(day * DAY);
      expect(expiryReason({ now, expiresAt: windows.expiresAt, idleExpiresAt: idle })).toBeNull();
      idle = nextIdleExpiry({ now, expiresAt: windows.expiresAt, activeRole: 'customer' });
    }
    expect(expiryReason({ now: at(30 * DAY), expiresAt: windows.expiresAt, idleExpiresAt: idle })).toBe('absolute');
  });
});

describe('the idle window', () => {
  it('ends a customer session after 14 quiet days', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(expiryReason({ now: at(14 * DAY - 1000), ...windows })).toBeNull();
    expect(expiryReason({ now: at(14 * DAY), ...windows })).toBe('idle');
  });

  it('ends an admin session after 2 quiet hours', () => {
    const windows = sessionWindows('admin', SIGNED_IN);
    expect(expiryReason({ now: at(2 * HOUR - 1000), ...windows })).toBeNull();
    expect(expiryReason({ now: at(2 * HOUR), ...windows })).toBe('idle');
  });

  it('moves forward on each request, for a customer', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    const used = at(10 * DAY);
    const next = nextIdleExpiry({ now: used, expiresAt: windows.expiresAt, activeRole: 'customer' });
    expect(next.toISOString()).toBe(new Date(used.getTime() + 14 * DAY).toISOString());
  });

  it('moves forward on each request, for admin staff', () => {
    const windows = sessionWindows('admin', SIGNED_IN);
    const used = at(1 * HOUR);
    const next = nextIdleExpiry({ now: used, expiresAt: windows.expiresAt, activeRole: 'admin' });
    expect(next.toISOString()).toBe(new Date(used.getTime() + 2 * HOUR).toISOString());
  });

  it('never moves past the absolute expiry', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    const used = at(29 * DAY);
    const next = nextIdleExpiry({ now: used, expiresAt: windows.expiresAt, activeRole: 'customer' });
    // 29 days + 14 idle days would be day 43; the cap is day 30.
    expect(next.toISOString()).toBe(windows.expiresAt.toISOString());
  });

  it('never moves past the absolute expiry for admin staff either', () => {
    const windows = sessionWindows('admin', SIGNED_IN);
    const used = at(11 * HOUR);
    const next = nextIdleExpiry({ now: used, expiresAt: windows.expiresAt, activeRole: 'admin' });
    expect(next.toISOString()).toBe(windows.expiresAt.toISOString());
  });
});

describe('revocation', () => {
  it('wins over both clocks', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(expiryReason({ now: at(MINUTE), ...windows, revokedAt: at(MINUTE) })).toBe('revoked');
  });

  it('wins even when the session would otherwise have expired', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(expiryReason({ now: at(60 * DAY), ...windows, revokedAt: at(MINUTE) })).toBe('revoked');
  });

  it('treats a null revokedAt as not revoked', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(expiryReason({ now: at(MINUTE), ...windows, revokedAt: null })).toBeNull();
  });
});

describe('bad data fails closed', () => {
  it('treats an unparseable date as expired', () => {
    const now = new Date('2026-12-30T09:00:00.000Z');
    expect(expiryReason({ now, expiresAt: 'not a date', idleExpiresAt: at(DAY) })).toBe('absolute');
    expect(expiryReason({ now, expiresAt: at(DAY), idleExpiresAt: 'not a date' })).toBe('absolute');
  });

  it('accepts dates as ISO strings, which is what Postgres returns', () => {
    const windows = sessionWindows('customer', SIGNED_IN);
    expect(
      expiryReason({
        now: at(MINUTE),
        expiresAt: windows.expiresAt.toISOString(),
        idleExpiresAt: windows.idleExpiresAt.toISOString(),
      }),
    ).toBeNull();
  });
});

describe('the last_seen_at throttle', () => {
  it('writes on the first request', () => {
    expect(shouldRefreshLastSeen({ now: SIGNED_IN, lastSeenAt: SIGNED_IN })).toBe(false);
    expect(shouldRefreshLastSeen({ now: at(5 * MINUTE), lastSeenAt: SIGNED_IN })).toBe(true);
  });

  it('does not write more often than every five minutes', () => {
    expect(shouldRefreshLastSeen({ now: at(4 * MINUTE), lastSeenAt: SIGNED_IN })).toBe(false);
    expect(shouldRefreshLastSeen({ now: at(4 * MINUTE + 59 * 1000), lastSeenAt: SIGNED_IN })).toBe(false);
  });

  it('writes when the stored value is unreadable', () => {
    expect(shouldRefreshLastSeen({ now: SIGNED_IN, lastSeenAt: 'nonsense' })).toBe(true);
  });
});

describe('the cookie Max-Age', () => {
  it('is the absolute lifetime in seconds', () => {
    expect(cookieMaxAgeSeconds('customer')).toBe(30 * 24 * 60 * 60);
    expect(cookieMaxAgeSeconds('business_owner')).toBe(30 * 24 * 60 * 60);
    expect(cookieMaxAgeSeconds('admin')).toBe(12 * 60 * 60);
  });
});
