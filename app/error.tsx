'use client'

import { Logo } from '@/components/brand/logo'

/**
 * Something broke while this page was rendering.
 *
 * One sentence, one button. The button reloads the page, which is the only
 * honest fix available from here.
 */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-16 text-center">
      <Logo variant="lockup" size={26} tone="brown" />
      <h1 className="mt-8 type-h1 text-ink">Something went wrong</h1>
      <p className="mt-3 max-w-[44ch] type-body text-ink-muted">
        This page could not load. Try again, and if it keeps happening come back in a few minutes.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex h-11 items-center justify-center rounded-[8px] bg-primary px-5 type-small font-medium text-primary-foreground hover:bg-brand-700"
      >
        Try again
      </button>
    </main>
  )
}
