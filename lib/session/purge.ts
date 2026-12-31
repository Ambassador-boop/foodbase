/**
 * Purging old sessions.
 *
 * A session row is created for every signed-in device and is never reused. Left
 * alone the table grows with rows nobody will read again: expired a year ago,
 * revoked at sign-out, belonging to an account that has since been deleted.
 *
 * The rule: a row is purged once it has been unusable for 30 days. "Unusable"
 * means expired (`expires_at` in the past) or revoked (`revoked_at` set), and
 * the 30 days are counted from whichever of those happened. Nothing younger is
 * touched, so the security screens can still show a recent sign-out and an
 * investigation a week later has something to read.
 *
 * Deletion is batched: one statement deletes at most `PURGE_BATCH_SIZE` rows, and
 * the caller repeats until a batch comes back short. That keeps a single request
 * from holding a long lock on a table the sign-in path writes to.
 */

import { query, rowsOf } from '../db';

/** How long an unusable session is kept before it is deleted. */
export const PURGE_AFTER_DAYS = 30;

/** Rows per statement. */
export const PURGE_BATCH_SIZE = 1000;

/** How many batches one request will run before stopping and reporting. */
export const PURGE_MAX_BATCHES = 50;

/**
 * One batch. `RETURNING id` is what makes the count exact: the number of rows
 * the statement actually deleted, not a second query that could disagree.
 *
 * The subquery is the whole rule, in one place:
 *   - revoked more than 30 days ago, or
 *   - expired more than 30 days ago.
 * A row that is neither is not selected, whatever else it looks like.
 */
export const SESSION_PURGE_BATCH_SQL = `DELETE FROM sessions
 WHERE id IN (
   SELECT id
     FROM sessions
    WHERE (revoked_at IS NOT NULL AND revoked_at < now() - interval '30 days')
       OR (expires_at < now() - interval '30 days')
    ORDER BY expires_at
    LIMIT ${PURGE_BATCH_SIZE}
 )
 RETURNING id`;

export interface PurgeableSession {
  expiresAt: Date | string;
  revokedAt?: Date | string | null;
}

function time(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * The same rule as the SQL, as a function.
 *
 * The route uses the SQL (one statement, one lock); this exists so the rule can
 * be tested without a database, and so the boundary is written down twice in
 * two forms that must agree.
 */
export function isPurgeable(session: PurgeableSession, now: Date = new Date()): boolean {
  const cutoff = now.getTime() - PURGE_AFTER_DAYS * 24 * 60 * 60 * 1000;
  if (session.revokedAt) {
    const revoked = time(session.revokedAt);
    return !Number.isNaN(revoked) && revoked < cutoff;
  }
  const expires = time(session.expiresAt);
  return !Number.isNaN(expires) && expires < cutoff;
}

export interface PurgeResult {
  deleted: number;
  batches: number;
  /** True when the last batch was full and the limit stopped the run. */
  more: boolean;
}

/**
 * Run batches until one comes back short, or the cap is reached.
 *
 * `runBatch` is injectable so the loop can be tested without a database: it
 * returns the number of rows the statement deleted.
 */
export async function purgeSessions(
  runBatch: () => Promise<number> = defaultRunBatch,
  maxBatches: number = PURGE_MAX_BATCHES,
): Promise<PurgeResult> {
  let deleted = 0;
  let batches = 0;
  for (let index = 0; index < maxBatches; index += 1) {
    const count = await runBatch();
    batches += 1;
    deleted += count;
    if (count < PURGE_BATCH_SIZE) return { deleted, batches, more: false };
  }
  return { deleted, batches, more: true };
}

async function defaultRunBatch(): Promise<number> {
  const raw = await query(SESSION_PURGE_BATCH_SQL, []);
  return rowsOf<{ id: string }>(raw).length;
}
