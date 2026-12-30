import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession, setActiveRole } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { defaultLandingPath, safeNextTarget } from '@/lib/hosts';
import { parseBody, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';

const Body = z.object({
  role: z.enum(['customer', 'business_owner', 'admin']),
  next: z.string().max(2000).optional(),
});

/**
 * POST /api/auth/active-role
 *
 * What accounts.foodbase.ng/choose posts. The role must be one the person
 * actually holds: the check is in `setActiveRole`, against user_roles, not
 * against what the browser sent.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireSession();
    if (!auth.ok) return auth.response;

    const parsed = await parseBody(request, Body, 'Choose where to go.');
    if (!parsed.ok) return parsed.response;

    const changed = await setActiveRole(auth.session.id, auth.session.userId, parsed.data.role);
    if (!changed) return fail('FORBIDDEN', 'That role is not on your account.', 403);

    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: parsed.data.role,
      action: 'auth.active_role_changed',
      targetType: 'session',
      targetId: auth.session.id,
      metadata: { from: auth.session.activeRole, to: parsed.data.role },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    const next = safeNextTarget(parsed.data.next ?? null);
    return NextResponse.json({
      success: true,
      activeRole: parsed.data.role,
      redirectUrl: next ?? defaultLandingPath(parsed.data.role),
    });
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/auth/active-role', request });
  }
}
