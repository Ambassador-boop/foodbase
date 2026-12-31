'use client';

import { useEffect, useState } from 'react';
import { PasswordResetFlow } from '@/components/auth/password-reset-flow';

/**
 * accounts.foodbase.ng/reset-password
 *
 * The same flow as /forgot-password, with two ways in from a link:
 *
 *  - `?otpId=…` starts at the code step (a support reply, for example);
 *  - `?otpId=…&token=…` is the set-password link an admin's account creation
 *    emails a new staff member, and starts at the new-password step, because
 *    the token already proves the address.
 *
 * The parameters are read on mount rather than through useSearchParams so the
 * page needs no Suspense boundary. The token is never put anywhere but the one
 * POST body it belongs in: no storage, no logging.
 */
export default function ResetPasswordPage() {
  const [otpId, setOtpId] = useState<string | undefined>(undefined);
  const [token, setToken] = useState<string | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setOtpId(params.get('otpId') ?? undefined);
    setToken(params.get('token') ?? undefined);
    setReady(true);
  }, []);

  if (!ready) return null;
  return <PasswordResetFlow initialOtpId={otpId} initialToken={token} />;
}
