'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiErrorMessage } from '@/lib/api/errors';
import { accountsHref } from '@/lib/links';
import { ContinueWithGoogle, GoogleDivider } from '@/components/auth/google-button';

/**
 * accounts.foodbase.ng/sign-up/customer
 *
 * Name, email, password, optional phone. Creates a customer: users.role =
 * 'customer' and a user_roles row, then signs them in and sends them to the
 * restaurants near them.
 */
export default function CustomerSignUpPage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/sign-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, email, password, phone: phone || undefined }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(apiErrorMessage(data, 'We could not create the account. Check the details and try again.'));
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
      <h1 className="dash-display text-[30px] leading-tight text-[var(--dash-ink-1)]">Create your account</h1>
      <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">Order from restaurants near you.</p>

      {error && (
        <p role="alert" className="mt-5 rounded-[8px] border border-[var(--dash-danger)] bg-[var(--dash-danger-bg)] px-3 py-2.5 text-[13px] text-[var(--dash-danger)]">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="firstName">First name</Label>
            <Input
              id="firstName"
              autoComplete="given-name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lastName">Last name</Label>
            <Input
              id="lastName"
              autoComplete="family-name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              required
            />
          </div>
        </div>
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
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={10}
            required
            aria-describedby="password-hint"
          />
          <p id="password-hint" className="text-[12px] text-[var(--dash-ink-4)]">
            At least 10 characters.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone (optional)</Label>
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0803 123 4567"
          />
        </div>
        <Button type="submit" disabled={loading} className="h-11 w-full" aria-busy={loading}>
          {loading ? 'Creating your account' : 'Create account'}
        </Button>
      </form>

      <GoogleDivider />
      <ContinueWithGoogle />

      <p className="mt-7 text-center text-[13px] text-[var(--dash-ink-3)]">
        Already have an account?{' '}
        <Link href={accountsHref('/sign-in')} className="font-medium text-[var(--dash-brown)] hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
