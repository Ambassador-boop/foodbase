'use client';

import { useEffect, useState } from 'react';
import { PasswordResetFlow } from '@/components/auth/password-reset-flow';

/**
 * accounts.foodbase.ng/reset-password
 *
 * The same flow as /forgot-password, able to start at the code step when the
 * address carries `?otpId=…`. The `otpId` is read on mount rather than through
 * useSearchParams so the page needs no Suspense boundary.
 */
export default function ResetPasswordPage() {
  const [otpId, setOtpId] = useState<string | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setOtpId(params.get('otpId') ?? undefined);
    setReady(true);
  }, []);

  if (!ready) return null;
  return <PasswordResetFlow initialOtpId={otpId} />;
}
