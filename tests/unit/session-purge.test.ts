import { describe, expect, it, vi } from 'vitest';
import {
  PURGE_AFTER_DAYS,
  PURGE_BATCH_SIZE,
  PURGE_MAX_BATCHES,
  SESSION_PURGE_BATCH_SQL,
  isPurgeable,
  purgeSessions,
} from '@/lib/session/purge';

/**
 * The session purge.
 *
 * Two things are worth pinning down: the rule (only rows that have been
 * unusable for 30 days) and the batching (1000 at a time, stop when a batch
 * comes back short).
 *
 * `isPurgeable` is the rule as a function, tested at the boundary; the SQL
 * constant is asserted to say the same thing. The loop takes its batch runner
 * as an argument, so no database is involved.
 */

const NOW = new Date('2026-12-31T03:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);
const daysAhead = (days: number) => new Date(NOW.getTime() + days * DAY);

describe('the 30-day rule', () => {
  it('keeps a session that is still valid', () => {
    expect(isPurgeable({ expiresAt: daysAhead(5), revokedAt: null }, NOW)).toBe(false);
  });

  it('keeps a session that expired yesterday', () => {
    expect(isPurgeable({ expiresAt: daysAgo(1), revokedAt: null }, NOW)).toBe(false);
  });

  it('keeps a session that expired 29 days ago, and purges it at 31', () => {
    expect(isPurgeable({ expiresAt: daysAgo(29), revokedAt: null }, NOW)).toBe(false);
    expect(isPurgeable({ expiresAt: daysAgo(31), revokedAt: null }, NOW)).toBe(true);
  });

  it('counts from revocation, not from expiry', () => {
    // Revoked an hour ago, but the absolute expiry was a year ago: kept,
    // because a recent sign-out is what the security screen shows.
    expect(isPurgeable({ expiresAt: daysAgo(365), revokedAt: daysAgo(1) }, NOW)).toBe(false);
    expect(isPurgeable({ expiresAt: daysAhead(10), revokedAt: daysAgo(31) }, NOW)).toBe(true);
  });

  it('treats the boundary as exclusive: exactly 30 days is not yet old', () => {
    expect(isPurgeable({ expiresAt: daysAgo(30), revokedAt: null }, NOW)).toBe(false);
    expect(isPurgeable({ expiresAt: daysAgo(30.001), revokedAt: null }, NOW)).toBe(true);
  });

  it('accepts the strings the driver returns as well as Dates', () => {
    expect(isPurgeable({ expiresAt: daysAgo(40).toISOString(), revokedAt: null }, NOW)).toBe(true);
    expect(isPurgeable({ expiresAt: daysAhead(2).toISOString(), revokedAt: null }, NOW)).toBe(false);
  });

  it('does not purge a row whose dates are unreadable', () => {
    expect(isPurgeable({ expiresAt: 'not a date', revokedAt: null }, NOW)).toBe(false);
  });
});

describe('the SQL', () => {
  const sql = SESSION_PURGE_BATCH_SQL.toLowerCase();

  it('selects only old rows, on both conditions', () => {
    expect(sql).toContain("interval '30 days'");
    expect(sql).toContain('revoked_at is not null');
    expect(sql).toContain('expires_at <');
    expect(PURGE_AFTER_DAYS).toBe(30);
  });

  it('deletes in batches of 1000 and returns what it deleted', () => {
    expect(sql).toContain('delete from sessions');
    expect(sql).toContain(`limit ${PURGE_BATCH_SIZE}`);
    expect(sql).toContain('returning id');
    expect(PURGE_BATCH_SIZE).toBe(1000);
  });

  it('never touches a row that is neither revoked nor expired', () => {
    // The delete is scoped by a subquery whose WHERE is one OR of two dated
    // conditions. A bare `DELETE FROM sessions` has no such scope, and that is
    // the mistake this catches.
    expect(sql).toMatch(/delete from sessions\s+where id in \(/);
    expect(sql).not.toMatch(/delete from sessions\s+returning/);
  });
});

describe('the loop', () => {
  it('stops as soon as a batch comes back short', async () => {
    const runBatch = vi.fn().mockResolvedValueOnce(PURGE_BATCH_SIZE).mockResolvedValueOnce(7);
    const result = await purgeSessions(runBatch);
    expect(result).toEqual({ deleted: PURGE_BATCH_SIZE + 7, batches: 2, more: false });
    expect(runBatch).toHaveBeenCalledTimes(2);
  });

  it('stops after one batch when it was already short', async () => {
    const runBatch = vi.fn().mockResolvedValue(3);
    const result = await purgeSessions(runBatch);
    expect(result).toEqual({ deleted: 3, batches: 1, more: false });
  });

  it('gives up at the cap and says there is more to do', async () => {
    const runBatch = vi.fn().mockResolvedValue(PURGE_BATCH_SIZE);
    const result = await purgeSessions(runBatch, 3);
    expect(result).toEqual({ deleted: 3 * PURGE_BATCH_SIZE, batches: 3, more: true });
    expect(PURGE_MAX_BATCHES).toBe(50);
  });

  it('does nothing when there is nothing to delete', async () => {
    const runBatch = vi.fn().mockResolvedValue(0);
    expect(await purgeSessions(runBatch)).toEqual({ deleted: 0, batches: 1, more: false });
  });
});
