'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { accountsUrl, customerHref } from '@/lib/links';

/**
 * The profile menu in the app.foodbase.ng header: My account, Log out.
 *
 * A plain button and a small panel rather than a dropdown library: two items do
 * not need a menu primitive, and this keeps the customer account free of client
 * JavaScript beyond the toggle itself.
 */
export function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const container = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (container.current && !container.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const signOut = async () => {
    setBusy(true);
    try {
      await fetch('/api/auth/sign-out', { method: 'POST' });
    } catch {
      // The cookie is cleared by the response; if the request failed the person
      // can still sign out from accounts.foodbase.ng/security.
    } finally {
      window.location.assign(accountsUrl('/sign-in'));
    }
  };

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="dash-tap flex h-9 items-center gap-2 rounded-[6px] px-2 text-[13px] font-medium text-[var(--dash-ink-2)] hover:bg-[var(--dash-surface-sunken)]"
      >
        <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--dash-sand)] text-[12px] font-semibold text-[var(--dash-brown)]">
          You
        </span>
        Account
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 w-[180px] overflow-hidden rounded-[8px] border border-[var(--dash-line)] bg-white py-1 shadow-[var(--dash-shadow-pop)]"
        >
          <Link
            role="menuitem"
            href={customerHref('/')}
            className="block px-3 py-2 text-[13px] text-[var(--dash-ink-1)] hover:bg-[var(--dash-surface-sunken)]"
            onClick={() => setOpen(false)}
          >
            My account
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => void signOut()}
            disabled={busy}
            className="block w-full px-3 py-2 text-left text-[13px] text-[var(--dash-ink-1)] hover:bg-[var(--dash-surface-sunken)] disabled:opacity-60"
          >
            {busy ? 'Signing out' : 'Log out'}
          </button>
        </div>
      )}
    </div>
  );
}
