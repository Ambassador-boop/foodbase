import type { Metadata } from 'next';
import Link from 'next/link';
import { accountsHref } from '@/lib/links';

export const metadata: Metadata = {
  title: 'Create your account',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * accounts.foodbase.ng/sign-up
 *
 * Two large options, nothing else. The choice decides what is created: a
 * customer account here, or the existing restaurant registration, which this
 * batch only moves to the accounts host.
 */
export default function SignUpChoicePage() {
  return (
    <div>
      <h1 className="dash-display text-[30px] leading-tight text-[var(--dash-ink-1)]">Create your account</h1>
      <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">What are you here to do?</p>

      <div className="mt-7 flex flex-col gap-3">
        <Link
          href={accountsHref('/sign-up/customer')}
          className="group flex flex-col gap-1.5 rounded-[10px] border border-[var(--dash-line-strong)] bg-white p-5 transition-colors hover:border-[var(--dash-brown)] hover:bg-[var(--dash-surface-sunken)] focus-visible:border-[var(--dash-brown)]"
        >
          <span className="text-[15px] font-semibold text-[var(--dash-ink-1)]">I want to order food</span>
          <span className="text-[13px] text-[var(--dash-ink-3)]">Order from restaurants near you.</span>
        </Link>

        <Link
          href={accountsHref('/sign-up/restaurant')}
          className="group flex flex-col gap-1.5 rounded-[10px] border border-[var(--dash-line-strong)] bg-white p-5 transition-colors hover:border-[var(--dash-brown)] hover:bg-[var(--dash-surface-sunken)] focus-visible:border-[var(--dash-brown)]"
        >
          <span className="text-[15px] font-semibold text-[var(--dash-ink-1)]">I own a restaurant</span>
          <span className="text-[13px] text-[var(--dash-ink-3)]">Take orders, manage your kitchen and get paid.</span>
        </Link>
      </div>

      <p className="mt-7 text-center text-[13px] text-[var(--dash-ink-3)]">
        Already have an account?{' '}
        <Link href={accountsHref('/sign-in')} className="font-medium text-[var(--dash-brown)] hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
