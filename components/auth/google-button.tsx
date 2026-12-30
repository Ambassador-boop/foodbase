'use client';

/**
 * The Google button and its divider.
 *
 * Google sign-in only ever produces a customer account (see the callback), so
 * the button is offered where a customer would look for it. It is a plain link
 * to the start route: the flow needs a full navigation, not a fetch.
 */

export function GoogleDivider() {
  return (
    <div className="my-5 flex items-center gap-3" aria-hidden="true">
      <span className="h-px flex-1 bg-[var(--dash-line)]" />
      <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--dash-ink-4)]">or</span>
      <span className="h-px flex-1 bg-[var(--dash-line)]" />
    </div>
  );
}

export function ContinueWithGoogle({ next }: { next?: string | null }) {
  const href = next
    ? `/api/auth/google/start?next=${encodeURIComponent(next)}`
    : '/api/auth/google/start';

  return (
    <a
      href={href}
      className="dash-tap flex h-11 w-full items-center justify-center gap-2.5 rounded-[8px] border border-[var(--dash-line-strong)] bg-white text-[13.5px] font-medium text-[var(--dash-ink-1)] transition-colors hover:bg-[var(--dash-surface-sunken)]"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62Z" />
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
        <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
      </svg>
      Continue with Google
    </a>
  );
}
