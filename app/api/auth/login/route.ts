import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/active-business';
import { env } from '@/lib/env';
import { parseBody, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';
import { clientIp } from '@/lib/rate-limit';
import { signInWithPassword } from '@/lib/auth/sign-in';

/**
 * POST /api/auth/login
 *
 * Kept because the Median app calls it, and because every existing bookmark and
 * script that posts here must keep working. It now does exactly what
 * /api/auth/sign-in does: a real session row, a session cookie, the same
 * messages, the same audit rows. The only difference is the response shape,
 * which is the one this endpoint has always returned.
 */

const LoginBody = z.object({
  email: z.string().trim().min(1, 'Enter your email address').max(320).email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password').max(200),
  next: z.string().max(2000).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseBody(request, LoginBody, 'Enter your email address and password.');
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

    // Business owners keep the active-business cookie they have always had.
    if (result.user.businessId) {
      const cookieStore = await cookies();
      cookieStore.set(ACTIVE_BUSINESS_COOKIE, result.user.businessId, {
        httpOnly: true,
        secure: env.isProduction,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return NextResponse.json({
      success: true,
      user: result.user,
      roles: result.roles,
      activeRole: result.session.activeRole,
      redirectUrl: result.redirectUrl,
    });
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/auth/login', request });
  }
}
