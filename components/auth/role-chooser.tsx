'use client';

import { useState } from 'react';
import { ROLE_LABELS, type Role } from '@/lib/permissions';

/**
 * accounts.foodbase.ng/choose
 *
 * One card per role the person actually holds. The buttons post the choice to
 * /api/auth/active-role, which checks the role against user_roles before
 * changing the session, and answers with where to go next.
 */
export function RoleChooser({ roles }: { roles: Role[] }) {
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState('');

  const choose = async (role: Role) => {
    setBusy(role);
    setError('');
    try {
      const response = await fetch('/api/auth/active-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError('We could not switch you to that role. Try signing in again.');
        return;
      }
      window.location.assign(data.redirectUrl);
    } catch {
      setError('An error occurred. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const descriptions: Record<Role, string> = {
    customer: 'Order food, see your orders and your addresses.',
    business_owner: 'Your restaurant: orders, kitchen, menu and money.',
    admin: 'The FoodBase platform console.',
  };

  return (
    <div>
      <h1 className="dash-display text-[30px] leading-tight text-[var(--dash-ink-1)]">Where to?</h1>
      <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">
        This account holds more than one role. Pick the one to work as.
      </p>

      {error && (
        <p role="alert" className="mt-5 rounded-[8px] border border-[var(--dash-danger)] bg-[var(--dash-danger-bg)] px-3 py-2.5 text-[13px] text-[var(--dash-danger)]">
          {error}
        </p>
      )}

      <div className="mt-7 flex flex-col gap-3">
        {roles.map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => choose(role)}
            disabled={busy !== null}
            className="flex flex-col items-start gap-1.5 rounded-[10px] border border-[var(--dash-line-strong)] bg-white p-5 text-left transition-colors hover:border-[var(--dash-brown)] hover:bg-[var(--dash-surface-sunken)] disabled:opacity-60"
          >
            <span className="text-[15px] font-semibold text-[var(--dash-ink-1)]">
              {ROLE_LABELS[role]}
              {busy === role ? ' — opening' : ''}
            </span>
            <span className="text-[13px] text-[var(--dash-ink-3)]">{descriptions[role]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
