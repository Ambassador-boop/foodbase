import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getOne } from '@/lib/db';
import { requireSession, revokeSession } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { parseBody, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';

const SessionIdParam = z.object({
  sessionId: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, 'That session reference is not valid.'),
});

/**
 * DELETE /api/auth/sessions/[sessionId]
 *
 * Sign one device out. The session must belong to the caller: an id from
 * someone else's account is a 404, not a 403, so it does not confirm that the
 * session exists.
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const auth = await requireSession();
    if (!auth.ok) return auth.response;

    const parsed = SessionIdParam.safeParse(await params);
    if (!parsed.success) return fail('VALIDATION_ERROR', 'That session reference is not valid.', 422);

    const owned = await getOne('SELECT id FROM sessions WHERE id = $1 AND user_id = $2', [
      parsed.data.sessionId,
      auth.session.userId,
    ]);
    if (!owned) return fail('NOT_FOUND', 'That session is no longer signed in.', 404);

    await revokeSession(parsed.data.sessionId, 'signed_out_from_security');
    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'auth.sign_out',
      targetType: 'session',
      targetId: parsed.data.sessionId,
      metadata: { from: 'security_page' },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleUnexpected(error, { where: 'DELETE /api/auth/sessions/[sessionId]', request });
  }
}
