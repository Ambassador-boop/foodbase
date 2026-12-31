import Link from 'next/link'
import { Logo } from '@/components/brand/logo'

export const metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
}

/**
 * Nothing at this address.
 *
 * A heading, one sentence that says what happened and what to do, and one
 * button. No illustration, no search box that would need JavaScript.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-16 text-center">
      <Logo variant="lockup" size={26} tone="brown" />
      <h1 className="mt-8 type-h1 text-ink">This page does not exist</h1>
      <p className="mt-3 max-w-[44ch] type-body text-ink-muted">
        The address may be mistyped, or the page may have moved. Start again from the homepage.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-11 items-center justify-center rounded-[8px] bg-primary px-5 type-small font-medium text-primary-foreground hover:bg-brand-700"
      >
        Go to the homepage
      </Link>
    </main>
  )
}
