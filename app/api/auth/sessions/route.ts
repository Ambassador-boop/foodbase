import { NextRequest, NextResponse } from 'next/server';
import { requireSession, listSessions } from '@/lib/session';
import { handleUnexpected } from '@/lib/api/handler';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/sessions
 *
 * The signed-in person's active sessions, newest activity first. Never returns
 * the token or its hash: only the device label, the address, and the times.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireSession();
    if (!auth.ok) return auth.response;

    const sessions = await listSessions(auth.session.userId, auth.session.id);
    return NextResponse.json({ sessions });
  } catch (error) {
    return handleUnexpected(error, { where: 'GET /api/auth/sessions', request });
  }
}
