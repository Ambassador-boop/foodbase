import { NextRequest, NextResponse } from 'next/server';
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/active-business';
import { getSession, revokeSession, clearSessionCookie } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { handleUnexpected } from '@/lib/api/handler';

/**
 * POST /api/auth/sign-out
 *
 * Revokes the session row and expires the cookie. The row stays in the table
 * with `revoked_at` set, so the audit trail keeps saying that this device was
 * signed in and when it stopped.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (session) {
      await revokeSession(session.id, 'signed_out');
      await recordAudit({
        actorUserId: session.userId,
        actorRole: session.activeRole,
        action: 'auth.sign_out',
        targetType: 'session',
        targetId: session.id,
        ip: clientIp(request),
        userAgent: request.headers.get('user-agent'),
      });
    }

    await clearSessionCookie();
    const response = NextResponse.json({ success: true });
    response.cookies.set(ACTIVE_BUSINESS_COOKIE, '', { path: '/', maxAge: 0 });
    return response;
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/auth/sign-out', request });
  }
}
