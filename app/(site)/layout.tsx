import type { ReactNode } from 'react'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteHeader } from '@/components/site/site-header'

/**
 * The public site's frame.
 *
 * Everything in this route group shares the header and the footer. The
 * restaurant storefront at /[slug] is deliberately outside the group: it has
 * its own layout, its own colours per restaurant, and a cart that must not
 * inherit anything from here.
 */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <a
        href="#main"
        className="sr-only rounded-[8px] bg-surface px-4 py-3 type-small font-medium text-ink focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-line-strong"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  )
}
