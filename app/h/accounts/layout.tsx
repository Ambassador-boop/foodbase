import type { Metadata } from 'next'
import { EditorialFontScope } from '@/lib/editorial-fonts'
import { Logo } from '@/components/brand/logo'
import { siteUrl } from '@/lib/links'

/**
 * The accounts host: one centred column on the paper background, the logo at the
 * top, no side imagery. Everything that signs someone in or out lives here and
 * nowhere else.
 *
 * `noindex` is set on the layout so it applies to every page under it, and again
 * on each page that declares its own metadata, so a future page cannot forget.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
}

export default function AccountsLayout({ children }: { children: React.ReactNode }) {
  return (
    <EditorialFontScope>
      <div className="dash-surface flex min-h-screen flex-col bg-[var(--dash-cream)]">
        <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-10 sm:py-14">
          <a
            href={siteUrl('/')}
            aria-label="FoodBase home"
            className="mb-9 inline-flex items-center gap-2.5 self-start"
          >
            <Logo variant="mark" size={28} tone="brown" />
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--dash-ink-1)]">FoodBase</span>
          </a>
          {children}
        </main>
        <footer className="mx-auto w-full max-w-[440px] px-5 pb-8 text-[11.5px] leading-relaxed text-[var(--dash-ink-4)]">
          FoodBase is operated in conjunction with Wisdom Technologies.
        </footer>
      </div>
    </EditorialFontScope>
  )
}
