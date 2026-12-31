import type { Metadata } from 'next'
import Link from 'next/link'
import { ownerFacts } from '@/lib/site/content'
import { Container, Eyebrow, Section } from '@/components/site/section'

export const metadata: Metadata = {
  title: 'Security',
  description:
    'How FoodBase handles card details, PINs, sessions, rate limits, audit logs and staff access, written from what the product does today.',
  alternates: { canonical: 'https://foodbase.ng/security' },
  openGraph: {
    url: 'https://foodbase.ng/security',
    title: 'Security | FoodBase',
    description:
      'How FoodBase handles card details, PINs, sessions, rate limits, audit logs and staff access.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Security | FoodBase',
    description:
      'How FoodBase handles card details, PINs, sessions, rate limits, audit logs and staff access.',
  },
}

/**
 * Only what the code does today.
 *
 * Every line below is something you can point at in the repository: the PIN
 * gate in lib/security/pin.ts, the session list in lib/session.ts, the limiter
 * in lib/rate-limit.ts, the audit writer in lib/audit.ts and the role checks in
 * lib/permissions.ts. There are no certifications, no test claims and no uptime
 * numbers on this page, because none of them are things this page can prove.
 */
const practices = [
  {
    title: 'Connections use HTTPS',
    text: 'Every page and every request on the five FoodBase hosts is served over HTTPS. A request to the bare host is redirected to the secure one.',
  },
  {
    title: 'Card numbers are never stored by FoodBase',
    text: 'Card details are typed on the payment page, not in the FoodBase app. The card number never reaches a FoodBase database.',
  },
  {
    title: 'Sensitive actions need a PIN',
    text: 'Withdrawals, refunds, bank account changes and password changes on a restaurant account ask for the account PIN first. The PIN is stored as a hash, not as text.',
  },
  {
    title: 'Sessions can be reviewed and ended',
    text: 'The account shows the devices signed in, when each was last used, and lets you end any of them, or every other one at once.',
  },
  {
    title: 'Repeated failures are rate limited',
    text: 'Repeated failed sign-ins, refunds, withdrawals and public search requests are slowed down and then refused for a while. Sign-in answers the same way whether or not an email has an account.',
  },
  {
    title: 'Sensitive actions are recorded',
    text: 'Signing in and out, refunds, withdrawals, bank detail changes, password changes and staff actions are written to an audit log with the time, the account and the IP address.',
  },
  {
    title: 'Staff access is limited by role',
    text: 'Admin staff see only what their role allows. A role check runs on the server for every admin page and every admin request.',
  },
]

export default function SecurityPage() {
  return (
    <>
      <section className="bg-paper pb-10 pt-10 md:pb-14 md:pt-16">
        <Container>
          <Eyebrow>Security</Eyebrow>
          <h1 className="mt-3 max-w-[24ch] type-display text-ink">
            What FoodBase does to keep accounts and money safe.
          </h1>
          <p className="mt-4 max-w-[54ch] type-body text-ink-muted">
            This page describes the product as it is today. If something changes, this page changes
            with it.
          </p>
        </Container>
      </section>

      <Section>
        <ul className="grid gap-10 md:grid-cols-2 md:gap-x-16">
          {practices.map((practice) => (
            <li key={practice.title}>
              <h2 className="type-h3 text-ink">{practice.title}</h2>
              <p className="mt-2 type-body text-ink-muted">{practice.text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="surface">
        <h2 className="type-h2 text-ink">Reporting a security problem</h2>
        {ownerFacts.supportEmail ? (
          <p className="mt-3 max-w-[58ch] type-body text-ink-muted">
            Write to{' '}
            <a
              href={`mailto:${ownerFacts.supportEmail}`}
              className="text-brand-700 underline underline-offset-4"
            >
              {ownerFacts.supportEmail}
            </a>{' '}
            with what you found and how to reproduce it. Please do not test against a real
            restaurant&apos;s account or a real payment.
          </p>
        ) : (
          <p className="mt-3 max-w-[58ch] type-body text-ink-muted">
            FoodBase has no public security address published yet. This page will name one when the
            owner gives it.
          </p>
        )}
        <p className="mt-4 type-small">
          <Link
            href="/privacy"
            className="text-brand-700 underline underline-offset-4 hover:text-brand-800"
          >
            What we store, and why
          </Link>
        </p>
      </Section>
    </>
  )
}
