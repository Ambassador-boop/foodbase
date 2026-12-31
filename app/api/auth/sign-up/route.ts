import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getOne, query } from '@/lib/db';
import { generateId } from '@/lib/utils-extended';
import { hashPassword, validatePassword } from '@/lib/password';
import { parseBody, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';
import { RATE_LIMITS, clientIp, checkRateLimit } from '@/lib/rate-limit';
import { recordAudit } from '@/lib/audit';
import { applySessionCookie, createSession } from '@/lib/session';
import { defaultLandingPath } from '@/lib/hosts';
import { grantRole } from '@/lib/roles';
import { signInRateLimitMessage } from '@/lib/auth/messages';

/**
 * POST /api/auth/sign-up
 *
 * A customer account: name, email, password, optional phone. The person is
 * signed in immediately and sent to the restaurants near them.
 *
 * Two things this route deliberately does not say: whether the email already has
 * an account (the answer is "check your email", the same as a success), and
 * anything about the password beyond the policy sentence.
 */

const SignUpBody = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name').max(60),
  lastName: z.string().trim().min(1, 'Enter your last name').max(60),
  email: z.string().trim().min(1, 'Enter your email address').max(320).email('Enter a valid email address'),
  password: z.string().min(1, 'Choose a password').max(200),
  phone: z.string().trim().max(40).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseBody(request, SignUpBody, 'Check the details you entered.');
    if (!parsed.ok) return parsed.response;
    const { firstName, lastName, email, password, phone } = parsed.data;
    const normalisedEmail = email.trim().toLowerCase();

    const limited = await checkRateLimit(RATE_LIMITS.signUpIp, clientIp(request));
    if (!limited.allowed) {
      const response = fail('RATE_LIMITED', signInRateLimitMessage(limited.retryAfterSeconds), 429);
      response.headers.set('Retry-After', String(limited.retryAfterSeconds));
      return response;
    }

    const policy = validatePassword(password);
    if (!policy.ok) return fail('WEAK_PASSWORD', policy.message, 422, { password: [policy.message] });

    const existing = await getOne('SELECT id FROM users WHERE lower(email) = $1', [normalisedEmail]);
    if (existing) {
      // Same answer as a success. The person who owns the address can use
      // "Forgot password?"; someone else learns nothing.
      return NextResponse.json({ success: true, redirectUrl: defaultLandingPath('customer') });
    }

    const userId = generateId('usr');
    const passwordHash = await hashPassword(password);

    await query(
      `INSERT INTO users (id, email, password_hash, role, first_name, last_name, phone, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, 'customer', $4, $5, $6, true, now(), now())`,
      [userId, normalisedEmail, passwordHash, firstName, lastName, phone || null],
    );

    // Both role stores, written together by lib/roles.ts. If migration 0002 is
    // not applied yet this throws, and the account still exists with
    // users.role = 'customer': the sign-up is not worth failing over a table
    // that is about to exist, and GET /api/admin/health/roles reports the drift.
    await grantRole(userId, 'customer', {
      source: 'sign_up',
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    }).catch((error: unknown) => {
      console.error('[sign-up] role membership not written:', error);
    });

    const { token } = await createSession({
      userId,
      activeRole: 'customer',
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });
    await applySessionCookie(token, 'customer');

    await recordAudit({
      actorUserId: userId,
      actorRole: 'customer',
      action: 'auth.sign_in',
      targetType: 'user',
      targetId: userId,
      metadata: { created: 'customer' },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json(
      { success: true, redirectUrl: defaultLandingPath('customer') },
      { status: 201 },
    );
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/auth/sign-up', request });
  }
}
