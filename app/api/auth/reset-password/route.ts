import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getOne, query } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { hashSetPasswordToken } from '@/lib/auth/set-password';
import { hashesMatch } from '@/lib/session/token';
import { validatePassword } from '@/lib/password';
import { revokeOtherSessions } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { parseBody, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';
import { RATE_LIMITS, enforceRateLimit } from '@/lib/rate-limit';

/**
 * Two ways in, one route.
 *
 *  - `otp`: the six-digit code the person asked for at /forgot-password.
 *  - `token`: the long random token in a set-password link an admin's account
 *    creation emailed them. It is compared against the stored SHA-256, never
 *    against the token itself.
 *
 * Exactly one of the two is required, and which one is checked against the row:
 * a code cannot be used on a token row and a token cannot be used on a code row.
 */
const ResetPasswordBody = z
  .object({
    otpId: z.string().trim().min(1, 'This reset link is incomplete').max(100),
    otp: z.string().trim().regex(/^\d{4,8}$/, 'Enter the code from your email').optional(),
    token: z.string().trim().min(20, 'This link is incomplete').max(200).optional(),
    newPassword: z.string().min(1, 'Choose a new password').max(200),
  })
  .refine((value) => Boolean(value.otp) || Boolean(value.token), {
    message: 'Enter the code from your email, or open the link again.',
    path: ['otp'],
  });

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseBody(request, ResetPasswordBody, 'Check the code and your new password.');
    if (!parsed.ok) return parsed.response;
    const { otpId, otp, token, newPassword } = parsed.data;

    // The same policy as sign-up: 10 characters, and not a common password.
    const policy = validatePassword(newPassword);
    if (!policy.ok) return fail('WEAK_PASSWORD', policy.message, 422, { newPassword: [policy.message] });

    // 10 attempts per 10 minutes per connection, and the same again per reset
    // request, so neither one IP nor one code can be guessed through.
    const limitedByIp = await enforceRateLimit(request, RATE_LIMITS.otpVerifyIp);
    if (limitedByIp) return limitedByIp;
    const limitedByCode = await enforceRateLimit(request, RATE_LIMITS.otpVerifyEmail, { identifier: otpId });
    if (limitedByCode) return limitedByCode;

    // Get OTP record
    const otpRecord = await getOne(
      `SELECT * FROM password_reset_otps 
       WHERE id = $1 AND is_verified = false`,
      [otpId]
    );

    if (!otpRecord) {
      return fail('OTP_INVALID', 'Invalid or already used OTP', 400);
    }

    // Check if OTP is expired
    const expiresAt = new Date(otpRecord.expires_at);
    if (new Date() > expiresAt) {
      return fail('OTP_EXPIRED', 'OTP has expired', 400);
    }

    // Verify the secret: the token hash for a set-password link, the code
    // otherwise. A row is one or the other, never both.
    if (otpRecord.token_hash) {
      if (!token || !hashesMatch(String(otpRecord.token_hash), hashSetPasswordToken(token))) {
        return fail('OTP_INVALID', 'This link is not valid. Ask for a new one.', 400);
      }
    } else if (!otp || otpRecord.otp_code !== otp) {
      return fail('OTP_INVALID', 'Invalid OTP', 400);
    }

    // Hash new password
    const passwordHash = await hashPassword(newPassword);

    // Update user password and mark OTP as verified
    await query(
      'UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [passwordHash, otpRecord.user_id]
    );

    await query(
      'UPDATE password_reset_otps SET is_verified = true WHERE id = $1',
      [otpId]
    );

    // A reset means the old password is gone: every other session goes with it.
    await revokeOtherSessions(String(otpRecord.user_id), { reason: 'password_reset' });

    await recordAudit({
      actorUserId: String(otpRecord.user_id),
      actorRole: null,
      action: 'auth.password_reset',
      targetType: 'user',
      targetId: String(otpRecord.user_id),
      metadata: { via: otpRecord.token_hash ? 'set_password_link' : 'email_otp' },
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json(
      { 
        success: true, 
        message: 'Password reset successfully. Please login with your new password.' 
      },
      { status: 200 }
    );
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/auth/reset-password', request });
  }
}
