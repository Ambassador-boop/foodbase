import type { Metadata } from 'next'
import { accountsUrl } from '@/lib/links'
import { companyLine, hasContactDetails, ownerFacts } from '@/lib/site/content'
import { ClosingBand, Container, Eyebrow, Section } from '@/components/site/section'

export const metadata: Metadata = {
  title: 'About',
  description:
    'FoodBase is a Nigerian platform that lets restaurants take orders and get paid, and lets people order from restaurants near them.',
  alternates: { canonical: 'https://foodbase.ng/about' },
  openGraph: {
    url: 'https://foodbase.ng/about',
    title: 'About | FoodBase',
    description:
      'A Nigerian platform that lets restaurants take orders and get paid, and lets people order from restaurants near them.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'About | FoodBase',
    description:
      'A Nigerian platform that lets restaurants take orders and get paid, and lets people order from restaurants near them.',
  },
}

const principles = [
  {
    title: 'Fees are shown before you pay',
    text: 'The service fee and the delivery fee are on the checkout screen. Nothing is added after the payment page.',
  },
  {
    title: 'Restaurants see what they earn, and when',
    text: 'Every paid order shows whether the money is pending or available, and the date it becomes available.',
  },
  {
    title: 'Card details are never stored by FoodBase',
    text: 'Card numbers are typed on the payment page, not in the app. FoodBase keeps no card number.',
  },
]

export default function AboutPage() {
  const company = companyLine()

  return (
    <>
      <section className="bg-paper pb-10 pt-10 md:pb-14 md:pt-16">
        <Container>
          <Eyebrow>About</Eyebrow>
          <h1 className="mt-3 max-w-[22ch] type-display text-ink">
            A Nigerian platform for ordering and running a restaurant.
          </h1>
        </Container>
      </section>

      <Section>
        <div className="max-w-[62ch] space-y-5 type-body text-ink">
          <p>
            FoodBase is a Nigerian platform. It lets a restaurant take orders and get paid, and it
            lets people order from restaurants near them. Restaurants use dash.foodbase.ng.
            Customers order from foodbase.ng.
          </p>
          <p>
            For a customer, you search by address or by location, pick a restaurant, choose your
            food, and pay. The service fee and the delivery fee are both on the checkout screen
            before you pay.
          </p>
          <p>
            For a restaurant, orders arrive on one dashboard and on a kitchen screen. You set the
            menu, the opening hours, the delivery areas and their fees. Payments settle at 5:00 AM
            and you withdraw to your own bank account.
          </p>
        </div>
      </Section>

      <Section tone="surface">
        <h2 className="type-h1 text-ink">What the product holds to</h2>
        <ul className="mt-8 grid gap-8 md:grid-cols-3">
          {principles.map((principle) => (
            <li key={principle.title}>
              <h3 className="type-h3 text-ink">{principle.title}</h3>
              <p className="mt-2 type-body text-ink-muted">{principle.text}</p>
            </li>
          ))}
        </ul>
      </Section>

      {company || hasContactDetails() ? (
        <Section>
          <h2 className="type-h2 text-ink">Company</h2>
          <div className="mt-3 space-y-1 type-body text-ink-muted">
            {company ? <p>{company}</p> : null}
            {ownerFacts.address ? <p>{ownerFacts.address}</p> : null}
            {ownerFacts.supportEmail ? <p>{ownerFacts.supportEmail}</p> : null}
            {ownerFacts.phone ? <p>{ownerFacts.phone}</p> : null}
          </div>
        </Section>
      ) : null}

      <ClosingBand
        heading="Open your restaurant on FoodBase"
        sentence="One form, then your menu. The account is active as soon as you finish."
        href={accountsUrl('/sign-up/restaurant')}
        cta="Open a restaurant"
      />
    </>
  )
}
