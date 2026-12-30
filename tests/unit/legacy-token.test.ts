import { describe, expect, it } from 'vitest';
import {
  LEGACY_COOKIE_NAME,
  isLegacyPayload,
  legacyAcceptance,
  legacyWindowOpen,
  parseLegacyUntil,
} from '@/lib/session/legacy';

/**
 * The legacy token bridge.
 *
 * For 30 days after deploy an old `auth_token` cookie is still a way in, because
 * the alternative is signing out every customer and restaurant owner at once.
 * The window closes on a date in the environment, admin accounts are never
 * allowed through it, and a closed or missing date means closed: the failure
 * mode of this code is "nobody gets in on an old token", never "everybody does".
 */

const UNTIL = '2027-01-29';
const BEFORE = new Date('2027-01-15T12:00:00.000Z');
const AFTER = new Date('2027-02-15T12:00:00.000Z');

describe('the cookie it reads', () => {
  it('is still named auth_token', () => {
    expect(LEGACY_COOKIE_NAME).toBe('auth_token');
  });
});

describe('the cut-off date', () => {
  it('reads a bare date as the end of that day, UTC', () => {
    // Someone writing 2027-01-29 in an environment variable means "through the
    // 29th", not "until one minute past midnight".
    expect(parseLegacyUntil('2027-01-29')?.toISOString()).toBe('2027-01-29T23:59:59.999Z');
  });

  it('reads a full timestamp as given', () => {
    expect(parseLegacyUntil('2027-01-29T06:00:00Z')?.toISOString()).toBe('2027-01-29T06:00:00.000Z');
  });

  it('is null when missing, empty or unparseable', () => {
    expect(parseLegacyUntil(undefined)).toBeNull();
    expect(parseLegacyUntil(null)).toBeNull();
    expect(parseLegacyUntil('')).toBeNull();
    expect(parseLegacyUntil('   ')).toBeNull();
    expect(parseLegacyUntil('soon')).toBeNull();
  });
});

describe('the window', () => {
  it('is open before the date', () => {
    expect(legacyWindowOpen({ now: BEFORE, until: UNTIL })).toBe(true);
  });

  it('is closed on and after the date', () => {
    expect(legacyWindowOpen({ now: new Date('2027-01-29T23:59:59.999Z'), until: UNTIL })).toBe(false);
    expect(legacyWindowOpen({ now: AFTER, until: UNTIL })).toBe(false);
  });

  it('is closed when the variable is missing, which is the safe default', () => {
    expect(legacyWindowOpen({ now: BEFORE, until: null })).toBe(false);
    expect(legacyWindowOpen({ now: BEFORE, until: '' })).toBe(false);
    expect(legacyWindowOpen({ now: BEFORE, until: 'not a date' })).toBe(false);
  });

  it('accepts a Date as well as a string', () => {
    expect(legacyWindowOpen({ now: BEFORE, until: new Date(UNTIL) })).toBe(true);
  });
});

describe('what counts as a legacy token', () => {
  it('is a verified payload with a user id and no session id', () => {
    expect(isLegacyPayload({ userId: 'usr_1' })).toBe(true);
  });

  it('is not a session token, which carries a sid', () => {
    expect(isLegacyPayload({ userId: 'usr_1', sid: 'ses_1' })).toBe(false);
  });

  it('is not an empty or malformed payload', () => {
    expect(isLegacyPayload(null)).toBe(false);
    expect(isLegacyPayload(undefined)).toBe(false);
    expect(isLegacyPayload({} as never)).toBe(false);
    expect(isLegacyPayload({ userId: '' })).toBe(false);
    expect(isLegacyPayload({ sid: 'ses_1' })).toBe(false);
  });
});

describe('accepting one', () => {
  it('accepts a customer inside the window', () => {
    expect(legacyAcceptance({ now: BEFORE, until: UNTIL, role: 'customer' })).toEqual({
      ok: true,
      role: 'customer',
    });
  });

  it('accepts a business owner inside the window', () => {
    expect(legacyAcceptance({ now: BEFORE, until: UNTIL, role: 'business_owner' })).toEqual({
      ok: true,
      role: 'business_owner',
    });
  });

  it('refuses after the cut-off date', () => {
    const result = legacyAcceptance({ now: AFTER, until: UNTIL, role: 'customer' });
    expect(result).toEqual({ ok: false, reason: 'legacy window closed' });
  });

  it('refuses at the cut-off instant, not one second later', () => {
    const result = legacyAcceptance({ now: new Date('2027-01-29T23:59:59.999Z'), until: UNTIL, role: 'customer' });
    expect(result.ok).toBe(false);
  });

  it('never accepts an admin, even inside the window', () => {
    // The one case where a stale token would be a privilege problem rather than a
    // convenience: admin sessions are 12 hours for exactly this reason.
    expect(legacyAcceptance({ now: BEFORE, until: UNTIL, role: 'admin' })).toEqual({
      ok: false,
      reason: 'admins never accept legacy tokens',
    });
  });

  it('refuses an unknown role', () => {
    expect(legacyAcceptance({ now: BEFORE, until: UNTIL, role: 'staff' }).ok).toBe(false);
    expect(legacyAcceptance({ now: BEFORE, until: UNTIL, role: null }).ok).toBe(false);
    expect(legacyAcceptance({ now: BEFORE, until: UNTIL, role: undefined }).ok).toBe(false);
  });

  it('refuses an inactive account', () => {
    expect(legacyAcceptance({ now: BEFORE, until: UNTIL, role: 'customer', isActive: false })).toEqual({
      ok: false,
      reason: 'account inactive',
    });
  });

  it('checks the date before the role, so a closed window is the reason reported', () => {
    const result = legacyAcceptance({ now: AFTER, until: UNTIL, role: 'admin' });
    expect(result).toEqual({ ok: false, reason: 'legacy window closed' });
  });
});
