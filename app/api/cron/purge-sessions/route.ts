import { NextRequest, NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { purgeSessions } from '@/lib/session/purge';

export const dynamic = 'force-dynamic';

/**
 * GET /api/cron/purge-sessions
 *
 * Deletes sessions that have been expired or revoked for more than 30 days, in
 * batches of 1000, and reports how many rows went.
 *
 * Same guard as the settlement cron: `Authorization: Bearer $CRON_SECRET`. It is
 * on CSRF's exempt list for the same reason settlement is, because a scheduled
 * request carries no Origin and authenticates with the secret instead.
 *
 * Runs daily at 03:00 UTC (see vercel.json), an hour before settlement, so the
 * two never overlap on the same database.
 */
async function run(request: NextRequest) {
  const auth = cronAuthorized(request);
  if (auth === 'missing') return NextResponse.json({ error: 'Cron is not configured' }, { status: 500 });
  if (auth !== 'ok') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const result = await purgeSessions();
    return NextResponse.json({
      ok: true,
      deleted: result.deleted,
      batches: result.batches,
      // True means there was more to do than one request will take; tomorrow's
      // run continues where this one stopped.
      more: result.more,
    });
  } catch (error) {
    console.error('[cron] purge-sessions failed:', error);
    return NextResponse.json({ error: 'Purge failed' }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
