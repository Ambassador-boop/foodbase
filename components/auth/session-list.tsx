'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiErrorMessage } from '@/lib/api/errors';

interface SessionRow {
  id: string;
  current: boolean;
  deviceLabel: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  activeRole: string;
}

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * The session list.
 *
 * Device, when it was last used, and where it is from (the address only, never a
 * guess at a city). One Sign out per row, plus one button to sign out of every
 * other device. Signing out of the current device sends the browser to the
 * sign-in form, because staying on a page that now has no session is a loop.
 */
export function SessionList() {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/sessions', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) {
        setError(apiErrorMessage(data, 'We could not load your sessions.'));
        setSessions([]);
        return;
      }
      setSessions(data.sessions ?? []);
    } catch {
      setError('We could not load your sessions.');
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signOutOne = async (row: SessionRow) => {
    setBusy(row.id);
    setError('');
    try {
      const response = await fetch(`/api/auth/sessions/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
      if (!response.ok && response.status !== 404) {
        const data = await response.json().catch(() => null);
        setError(apiErrorMessage(data, 'We could not sign that device out.'));
        return;
      }
      if (row.current) {
        await fetch('/api/auth/sign-out', { method: 'POST' });
        window.location.assign('/sign-in');
        return;
      }
      await load();
    } catch {
      setError('We could not sign that device out.');
    } finally {
      setBusy(null);
    }
  };

  const signOutOthers = async () => {
    setBusy('others');
    setError('');
    try {
      const response = await fetch('/api/auth/sessions/revoke-others', { method: 'POST' });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(apiErrorMessage(data, 'We could not sign the other devices out.'));
        return;
      }
      await load();
    } catch {
      setError('We could not sign the other devices out.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <h1 className="dash-display text-[30px] leading-tight text-[var(--dash-ink-1)]">Your sessions</h1>
      <p className="mt-2 text-[13.5px] text-[var(--dash-ink-3)]">
        Every device signed in to this account. Sign out anything you do not recognise.
      </p>

      {error && (
        <p role="alert" className="mt-5 rounded-[8px] border border-[var(--dash-danger)] bg-[var(--dash-danger-bg)] px-3 py-2.5 text-[13px] text-[var(--dash-danger)]">
          {error}
        </p>
      )}

      {sessions === null && <p className="mt-6 text-[13px] text-[var(--dash-ink-3)]">Loading your sessions.</p>}

      {sessions !== null && sessions.length === 0 && (
        <p className="mt-6 rounded-[8px] border border-[var(--dash-line)] bg-white px-4 py-5 text-[13px] text-[var(--dash-ink-3)]">
          No active sessions were found. Signing in again will create one.
        </p>
      )}

      {sessions !== null && sessions.length > 0 && (
        <ul className="mt-6 divide-y divide-[var(--dash-line)] overflow-hidden rounded-[10px] border border-[var(--dash-line)] bg-white">
          {sessions.map((row) => (
            <li key={row.id} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-[var(--dash-ink-1)]">
                  {row.deviceLabel || 'Unknown device'}
                  {row.current && (
                    <span className="ml-2 rounded-full bg-[var(--dash-success-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--dash-success)]">
                      This device
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[12px] text-[var(--dash-ink-3)]">
                  Last used {when(row.lastSeenAt)}
                  {row.ip ? ` · ${row.ip}` : ''}
                </p>
                <p className="text-[12px] text-[var(--dash-ink-4)]">
                  Signed in {when(row.createdAt)} · expires {when(row.expiresAt)}
                </p>
              </div>
              <Button
                variant="outline"
                className="h-9 shrink-0 self-start sm:self-auto"
                disabled={busy !== null}
                onClick={() => void signOutOne(row)}
              >
                {busy === row.id ? 'Signing out' : 'Sign out'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Button
        variant="outline"
        className="mt-4 h-11 w-full"
        disabled={busy !== null || (sessions?.length ?? 0) < 2}
        onClick={() => void signOutOthers()}
      >
        {busy === 'others' ? 'Signing out other devices' : 'Sign out of all other devices'}
      </Button>
    </div>
  );
}
