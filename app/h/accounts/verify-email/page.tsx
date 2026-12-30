'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { accountsHref } from '@/lib/links';

/**
 * accounts.foodbase.ng/verify-email
 *
 * Two jobs, both unchanged from the old flow:
 *
 *  - With `?token=…` it hands the token to GET /api/auth/verify-email, which is
 *    the route that consumes it and redirects back to sign-in with the result.
 *    Doing it as a navigation rather than a fetch keeps the single place where a
 *    token is consumed, and keeps its redirect behaviour exactly as it was.
 *  - Without a token it explains what to do and offers the resend, which posts
 *    to the same route.
 */
export default function VerifyEmailPage() {
  const [state, setState] = useState<'checking' | 'resend' | 'sending' | 'sent' | 'error'>('checking');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('token');
    if (token) {
      window.location.replace(`/api/auth/verify-email?token=${encodeURIComponent(token)}`);
      return;
    }
    setState('resend');
  }, []);

  const resend = async () => {
    setState('sending');
    try {
      const response = await fetch('/api/auth/verify-email', { method: 'POST' });
      setState(response.ok ? 'sent' : 'error');
    } catch {
      setState('error');
    }
  };

  return (
    <div>
      <h1 className="dash-display text-[28px] leading-tight text-[var(--dash-ink-1)]">Confirm your email</h1>

      {state === 'checking' && (
        <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">Confirming your address.</p>
      )}

      {state === 'resend' && (
        <>
          <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">
            Open the link in the email we sent you. If it has expired, request a new one.
          </p>
          <Button onClick={resend} className="mt-6 h-11 w-full">
            Send a new link
          </Button>
        </>
      )}

      {state === 'sending' && (
        <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">Sending a new link.</p>
      )}

      {state === 'sent' && (
        <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">
          A new link is on its way. It expires in 72 hours.
        </p>
      )}

      {state === 'error' && (
        <p role="alert" className="mt-2 text-[13.5px] text-[var(--dash-danger)]">
          We could not send the link. Sign in and try again from your account.
        </p>
      )}

      <p className="mt-7 text-center text-[13px] text-[var(--dash-ink-3)]">
        <Link href={accountsHref('/sign-in')} className="font-medium text-[var(--dash-brown)] hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
