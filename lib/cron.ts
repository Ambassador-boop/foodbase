/**
 * The cron guard, in one place.
 *
 * Both cron routes check the same secret the same way, so they cannot drift:
 * `Authorization: Bearer $CRON_SECRET`, compared in constant time. A missing
 * secret is a configuration error (500), not an authorisation failure (401), so
 * the log says which one happened.
 */

import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { env } from './env';

export type CronAuth = 'ok' | 'missing' | 'invalid';

export function cronAuthorized(request: NextRequest): CronAuth {
  const secret = env.CRON_SECRET;
  if (!secret) return 'missing';
  const actual = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected) ? 'ok' : 'invalid';
}
