import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { accountsUrl, customerHref, siteUrl } from '@/lib/links'
import { Logo } from '@/components/brand/logo'
import { EditorialFontScope } from '@/lib/editorial-fonts'
import { AccessDenied } from '@/components/auth/access-denied'
import { ProfileMenu } from '@/components/auth/profile-menu'

export const metadata: Metadata = {
  title: 'Your account',
  robots: { index: false, follow: false, nocache: true },
}

export const dynamic = 'force-dynamic'

/**
 * app.foodbase.ng — the customer account, a first screen only in this batch.
 *
 * The guard is here rather than in the page so every screen added later under
 * this host inherits it: no session means the sign-in form with a way back, and
 * the wrong role means a 403 with the links that role can use.
 */
export default async function MyLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect(`${accountsUrl('/sign-in')}?next=${encodeURIComponent(`${customerHref('/')}`)}`)
  if (session.activeRole !== 'customer') return <AccessDenied activeRole={session.activeRole} where="this account" />

  return (
    <EditorialFontScope>
      <div className="dash-surface min-h-screen bg-[var(--dash-cream)]">
        <header className="border-b border-[var(--dash-line)]">
          <div className="mx-auto flex min-h-[56px] w-full max-w-[960px] items-center justify-between gap-4 px-4 sm:px-6">
            <Link href={customerHref('/')} aria-label="FoodBase account" className="flex items-center gap-2.5">
              <Logo variant="mark" size={26} tone="brown" />
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--dash-ink-1)]">FoodBase</span>
            </Link>
            <ProfileMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[960px] px-4 py-10 sm:px-6">{children}</main>
        <footer className="mx-auto w-full max-w-[960px] px-4 pb-10 text-[11.5px] text-[var(--dash-ink-4)] sm:px-6">
          <Link href={siteUrl('/')} className="hover:underline">
            Back to foodbase.ng
          </Link>
        </footer>
      </div>
    </EditorialFontScope>
  )
}
