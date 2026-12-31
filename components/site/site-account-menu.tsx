'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { accountsUrl } from '@/lib/links'

/**
 * The signed-in menu in the public header: My account, Log out.
 *
 * A plain button and a small panel rather than a menu library: two items do not
 * need a primitive, and this is the only JavaScript the header carries once
 * someone is signed in. `accountHref` is decided on the server from the role,
 * so a restaurant owner lands on dash.foodbase.ng and a customer on
 * app.foodbase.ng without this file knowing what a role is.
 */
export function SiteAccountMenu({ accountHref }: { accountHref: string }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const container = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (container.current && !container.current.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const signOut = async () => {
    setBusy(true)
    try {
      await fetch('/api/auth/sign-out', { method: 'POST' })
    } catch {
      // The cookie is cleared by the response; if the request failed the person
      // can still end the session from accounts.foodbase.ng/security.
    } finally {
      window.location.assign(accountsUrl('/sign-in'))
    }
  }

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-[8px] px-2 type-small font-medium text-ink hover:bg-brand-50"
      >
        <span
          aria-hidden="true"
          className="grid size-7 place-items-center rounded-full bg-brand-100 type-caption font-semibold text-brand-700"
        >
          You
        </span>
        Account
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account"
          className="absolute right-0 z-30 mt-1 w-[200px] overflow-hidden rounded-[8px] border border-line bg-surface py-1 raised"
        >
          <Link
            role="menuitem"
            href={accountHref}
            className="flex min-h-11 items-center px-3 type-small text-ink hover:bg-brand-50"
            onClick={() => setOpen(false)}
          >
            My account
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => void signOut()}
            disabled={busy}
            className="flex min-h-11 w-full items-center px-3 text-left type-small text-ink hover:bg-brand-50 disabled:opacity-60"
          >
            {busy ? 'Signing out' : 'Log out'}
          </button>
        </div>
      )}
    </div>
  )
}
