'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiErrorMessage } from '@/lib/api/errors';
import { accountsHref } from '@/lib/links';

type Step = 'email' | 'otp' | 'password' | 'success';

/**
 * The password reset flow, unchanged in behaviour from the page it came from.
 *
 * Three entries:
 *
 *  - /forgot-password starts at the email step;
 *  - /reset-password?otpId=… starts at the code step (a support reply);
 *  - /reset-password?otpId=…&token=… starts at the new-password step, which is
 *    the set-password link an admin's account creation sends a new staff member.
 *
 * The token is held in state and sent once, in the reset request. It is not
 * stored, put in a URL, or logged.
 */
export function PasswordResetFlow({ initialOtpId, initialToken }: { initialOtpId?: string; initialToken?: string }) {
  const [step, setStep] = useState<Step>(initialToken ? 'password' : initialOtpId ? 'otp' : 'email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [otpId, setOtpId] = useState(initialOtpId ?? '');

  const handleEmailSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(apiErrorMessage(data, 'We could not send the code. Try again in a moment.'));
        return;
      }
      setOtpId(data.otpId);
      setStep('otp');
    } catch {
      setError('An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (newPassword.length < 10) {
      setError('Use at least 10 characters.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Exactly one secret: the token from a set-password link, or the code
        // the person typed.
        body: JSON.stringify(initialToken ? { otpId, token: initialToken, newPassword } : { otpId, otp, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(apiErrorMessage(data, 'We could not reset the password. Check the code and try again.'));
        return;
      }
      setStep('success');
    } catch {
      setError('An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const errorBox = error ? (
    <p role="alert" className="mb-5 rounded-[8px] border border-[var(--dash-danger)] bg-[var(--dash-danger-bg)] px-3 py-2.5 text-[13px] text-[var(--dash-danger)]">
      {error}
    </p>
  ) : null;

  if (step === 'success') {
    return (
      <div>
        <h1 className="dash-display text-[28px] leading-tight text-[var(--dash-ink-1)]">Password reset</h1>
        <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">
          Your password has been changed and every other device has been signed out.
        </p>
        <Button asChild className="mt-6 h-11 w-full">
          <Link href={accountsHref('/sign-in')}>Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="dash-display text-[28px] leading-tight text-[var(--dash-ink-1)]">
        {step === 'email' ? 'Reset your password' : step === 'otp' ? 'Enter your code' : 'Choose a new password'}
      </h1>
      <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">
        {step === 'email'
          ? 'We will email you a six-digit code. It expires in ten minutes.'
          : step === 'otp'
            ? `Enter the six-digit code sent to ${email || 'your email'}.`
            : 'At least 10 characters, and not a password you use anywhere else.'}
      </p>

      {errorBox}

      {step === 'email' && (
        <form onSubmit={handleEmailSubmit} className="mt-6 space-y-4">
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
          <Button type="submit" disabled={loading} className="h-11 w-full" aria-busy={loading}>
            {loading ? 'Sending' : 'Send code'}
          </Button>
        </form>
      )}

      {step === 'otp' && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setStep('password');
          }}
          className="mt-6 space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="otp">Code</Label>
            <Input
              id="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
              maxLength={6}
              required
              className="dash-num text-center text-[22px] tracking-[0.3em]"
            />
          </div>
          <Button type="submit" disabled={otp.length !== 6} className="h-11 w-full">
            Continue
          </Button>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={handlePasswordReset} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="newPassword">New password</Label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword">Confirm password</Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={loading} className="h-11 w-full" aria-busy={loading}>
            {loading ? 'Saving' : 'Reset password'}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-[13px] text-[var(--dash-ink-3)]">
        <Link href={accountsHref('/sign-in')} className="font-medium text-[var(--dash-brown)] hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
