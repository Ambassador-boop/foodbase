import Link from 'next/link'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { accountsUrl, adminUrl, customerUrl, dashUrl } from '@/lib/links'
import { getSession } from '@/lib/session'
import { siteNav } from '@/lib/site/content'
import { SiteAccountMenu } from './site-account-menu'
import { SiteMobileMenu } from './site-mobile-menu'

/**
 * The public header.
 *
 * The logo on the left, four links, and one action on the right. A signed-in
 * person gets the account menu instead of the two sign-in links, with "My
 * account" pointing at the host their role belongs to: a restaurant owner has
 * nothing to do on the customer host.
 *
 * This is a server component. The only client JavaScript in the header is the
 * phone menu and, when someone is signed in, the two-item account panel.
 */

/** Where "My account" goes for the role the session is acting as. */
function accountHomeFor(role: string | null | undefined): string {
  if (role === 'admin') return adminUrl('/')
  if (role === 'business_owner') return dashUrl('/')
  return customerUrl('/')
}

async function currentSession() {
  try {
    return await getSession()
  } catch {
    // A session that cannot be read is treated as signed out. The public site
    // must render even when the database is unreachable.
    return null
  }
}

export async function SiteHeader() {
  const session = await currentSession()
  const signedIn = Boolean(session)
  const accountHref = accountHomeFor(session?.activeRole)

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center" aria-label="FoodBase home">
          {/* One logo, not two. A second responsive variant would put a second
              copy of the artwork into the page and the flight payload, and the
              lockup already fits a 360 px header beside the menu button. */}
          <Logo variant="lockup" size={24} tone="brown" decorative />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
          {siteNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="type-small font-medium text-ink underline-offset-4 hover:text-brand-700 hover:underline"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          {signedIn ? (
            <div className="hidden md:block">
              <SiteAccountMenu accountHref={accountHref} />
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Link
                href={accountsUrl('/sign-in')}
                className="inline-flex h-11 items-center px-3 type-small font-medium text-ink underline-offset-4 hover:text-brand-700 hover:underline"
              >
                Sign in
              </Link>
              <Button asChild size="sm">
                <a href={accountsUrl('/sign-up/restaurant')}>Open a restaurant</a>
              </Button>
            </div>
          )}

          <SiteMobileMenu
            signedIn={signedIn}
            accountHref={accountHref}
            signInHref={accountsUrl('/sign-in')}
            openRestaurantHref={accountsUrl('/sign-up/restaurant')}
          />
        </div>
      </div>
    </header>
  )
}
