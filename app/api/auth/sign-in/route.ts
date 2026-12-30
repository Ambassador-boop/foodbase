import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseBody, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';
import { clientIp } from '@/lib/rate-limit';
import { signInWithPassword } from '@/lib/auth/sign-in';

/**
 * POST /api/auth/sign-in
 *
 * The accounts host's sign-in. Sets the session cookie and answers with where
 * the browser should go next, computed from the roles the person holds and the
 * `next` parameter when it points inside FoodBase.
 *
 * Messages are fixed by the product: "Email or password is incorrect." for any
 * credential failure, and "Too many attempts. Try again in N minutes." when the
 * limiter says no. Nothing here says whether an email has an account.
 */

const SignInBody = z.object({
  email: z.string().trim().min(1, 'Enter your email address').max(320).email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password').max(200),
  next: z.string().max(2000).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseBody(request, SignInBody, 'Enter your email address and password.');
    if (!parsed.ok) return parsed.response;

    const result = await signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
      next: parsed.data.next ?? null,
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    if (!result.ok) {
      const response = fail(result.code, result.message, result.status);
      if (result.retryAfterSeconds) response.headers.set('Retry-After', String(result.retryAfterSeconds));
      return response;
    }

    return NextResponse.json({
      success: true,
      user: result.user,
      roles: result.roles,
      activeRole: result.session.activeRole,
      redirectUrl: result.redirectUrl,
    });
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/auth/sign-in', request });
  }
}
