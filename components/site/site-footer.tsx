import Link from 'next/link'
import {
  FacebookLogo,
  InstagramLogo,
  LinkedinLogo,
  TiktokLogo,
  XLogo,
} from '@phosphor-icons/react/dist/ssr'
import { accountsUrl } from '@/lib/links'
import { companyLine, hasContactDetails, ownerFacts, site } from '@/lib/site/content'
import { photoCredit } from '@/lib/site/images'

/**
 * The public footer.
 *
 * Four short columns, then the company details the owner actually gave us. A
 * value that is not in lib/site/content.ts is not printed: no empty line, no
 * placeholder address. There is no newsletter box, because there is no list to
 * put anyone on.
 */

const SOCIAL_ICONS = {
  Instagram: InstagramLogo,
  X: XLogo,
  Facebook: FacebookLogo,
  TikTok: TiktokLogo,
  LinkedIn: LinkedinLogo,
} as const

type FooterLink = { label: string; href: string; external?: boolean }

function columns(): Array<{ title: string; links: FooterLink[] }> {
  const company: FooterLink[] = [
    { label: 'About', href: '/about' },
    { label: 'Security', href: '/security' },
  ]

  // "Contact" is only offered when there is something to contact. With no
  // address to point at, a Contact link would be a dead end.
  if (ownerFacts.supportEmail) {
    company.push({ label: 'Contact', href: `mailto:${ownerFacts.supportEmail}`, external: true })
  } else if (ownerFacts.phone) {
    company.push({ label: 'Contact', href: `tel:${ownerFacts.phone.replace(/\s+/g, '')}`, external: true })
  }

  return [
    { title: 'Order', links: [{ label: 'Find restaurants', href: '/restaurants/near-me' }] },
    {
      title: 'Restaurants',
      links: [
        { label: 'For restaurants', href: '/for-restaurants' },
        { label: 'Pricing', href: '/pricing' },
        { label: 'Open a restaurant', href: accountsUrl('/sign-up/restaurant'), external: true },
      ],
    },
    { title: 'Company', links: company },
    {
      title: 'Legal',
      links: [
        { label: 'Terms', href: '/terms' },
        { label: 'Privacy', href: '/privacy' },
        { label: 'Refunds', href: '/refund-policy' },
        { label: 'Cancellations', href: '/cancellation-policy' },
      ],
    },
  ]
}

export function SiteFooter() {
  const year = new Date().getFullYear()
  const company = companyLine()
  const socials = ownerFacts.socials.filter((social) => social.href)

  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {columns().map((column) => (
            <div key={column.title}>
              <h2 className="type-caption font-semibold uppercase tracking-[0.08em] text-ink-muted">
                {column.title}
              </h2>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a
                        href={link.href}
                        className="type-small text-ink underline-offset-4 hover:text-brand-700 hover:underline"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="type-small text-ink underline-offset-4 hover:text-brand-700 hover:underline"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div>
              <p className="type-small font-medium text-ink">{site.name}</p>
              <p className="type-small text-ink-muted">{site.tagline}</p>
              {company ? <p className="mt-2 type-small text-ink-muted">{company}</p> : null}
              {hasContactDetails() ? (
                <div className="mt-2 space-y-1">
                  {ownerFacts.address ? (
                    <p className="type-small text-ink-muted">{ownerFacts.address}</p>
                  ) : null}
                  {ownerFacts.supportEmail ? (
                    <p className="type-small text-ink-muted">
                      <a
                        href={`mailto:${ownerFacts.supportEmail}`}
                        className="underline-offset-4 hover:text-brand-700 hover:underline"
                      >
                        {ownerFacts.supportEmail}
                      </a>
                    </p>
                  ) : null}
                  {ownerFacts.phone ? (
                    <p className="type-small text-ink-muted">
                      <a
                        href={`tel:${ownerFacts.phone.replace(/\s+/g, '')}`}
                        className="underline-offset-4 hover:text-brand-700 hover:underline"
                      >
                        {ownerFacts.phone}
                      </a>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="sm:text-right">
            {socials.length > 0 ? (
              <ul className="mb-3 flex gap-2 sm:justify-end">
                {socials.map((social) => {
                  const Icon = SOCIAL_ICONS[social.label as keyof typeof SOCIAL_ICONS]
                  if (!Icon) return null
                  return (
                    <li key={social.href}>
                      <a
                        href={social.href}
                        aria-label={social.label}
                        className="grid size-11 place-items-center rounded-[8px] border border-line text-ink hover:bg-brand-50"
                      >
                        <Icon size={18} aria-hidden="true" />
                      </a>
                    </li>
                  )
                })}
              </ul>
            ) : null}
            <p className="type-caption text-ink-muted">{photoCredit}</p>
            <p className="mt-1 type-caption text-ink-muted">
              © {year} {site.name}
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
