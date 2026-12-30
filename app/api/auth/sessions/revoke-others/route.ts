import { NextRequest, NextResponse } from 'next/server';
import { requireSession, revokeOtherSessions } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { handleUnexpected } from '@/lib/api/handler';

/**
 * POST /api/auth/sessions/revoke-others
 *
 * Sign out of all other devices. The current session is spared, so the person
 * stays where they are instead of being thrown back to the sign-in form they
 * just used.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireSession();
    if (!auth.ok) return auth.response;

    const revoked = await revokeOtherSessions(auth.session.userId, {
      exceptSessionId: auth.session.id,
      reason: 'signed_out_everywhere',
    });

    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'auth.sign_out_all',
      targetType: 'user',
      targetId: auth.session.userId,
      metadata: { revoked },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({ success: true, revoked });
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/auth/sessions/revoke-others', request });
  }
}
