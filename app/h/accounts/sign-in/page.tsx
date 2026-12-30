'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiErrorMessage } from '@/lib/api/errors';
import { accountsHref } from '@/lib/links';
import { SIGN_IN_ERROR_MESSAGES, WRONG_CREDENTIALS_MESSAGE } from '@/lib/auth/messages';
import { ContinueWithGoogle, GoogleDivider } from '@/components/auth/google-button';

/**
 * accounts.foodbase.ng/sign-in
 *
 * Email and password, nothing else. The `next` parameter is read from the
 * address bar on mount (not with useSearchParams, so the page needs no Suspense
 * boundary) and passed back to the API, which is where the allow-list lives: a
 * `next` pointing anywhere but the five FoodBase hosts is ignored there, not
 * here, so a client cannot talk it round.
 */
export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setNext(params.get('next'));
    const code = params.get('error');
    if (code) setError(SIGN_IN_ERROR_MESSAGES[code] ?? 'Sign-in did not complete. Try again.');
    if (params.get('email_verified') === '1') setNotice('Email confirmed. Thank you.');
    if (params.get('email_verified') === 'expired') setNotice('That confirmation link has expired. Sign in and request a new one.');
    if (params.get('registered') === '1') setNotice('Your restaurant is live. Sign in to finish setting it up.');
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, next: next ?? undefined }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(apiErrorMessage(data, WRONG_CREDENTIALS_MESSAGE));
        return;
      }
      window.location.assign(data.redirectUrl);
    } catch {
      setError('An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 className="dash-display text-[30px] leading-tight text-[var(--dash-ink-1)]">Sign in</h1>
      <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">Use the email address on your FoodBase account.</p>

      {notice && !error && (
        <p className="mt-5 rounded-[8px] border border-[var(--dash-success)] bg-[var(--dash-success-bg)] px-3 py-2.5 text-[13px] text-[var(--dash-success)]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-5 rounded-[8px] border border-[var(--dash-danger)] bg-[var(--dash-danger-bg)] px-3 py-2.5 text-[13px] text-[var(--dash-danger)]">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <Label htmlFor="password">Password</Label>
            <Link
              href={accountsHref('/forgot-password')}
              className="text-[12.5px] font-medium text-[var(--dash-brown)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        <Button type="submit" disabled={loading} className="h-11 w-full" aria-busy={loading}>
          {loading ? 'Signing in' : 'Sign in'}
        </Button>
      </form>

      <GoogleDivider />
      <ContinueWithGoogle next={next} />

      <p className="mt-7 text-center text-[13px] text-[var(--dash-ink-3)]">
        New to FoodBase?{' '}
        <Link href={accountsHref('/sign-up')} className="font-medium text-[var(--dash-brown)] hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
