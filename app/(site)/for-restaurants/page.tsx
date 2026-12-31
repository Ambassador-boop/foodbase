import type { Metadata } from 'next'
import Link from 'next/link'
import { accountsUrl } from '@/lib/links'
import { restaurantFaq } from '@/lib/site/faq'
import { FREE_WITHDRAWALS_PER_MONTH, MIN_WITHDRAWAL_NGN, OVERAGE_FEE_NGN } from '@/lib/withdrawal-policy'
import { AppScreenshot } from '@/components/site/app-screenshot'
import { ClosingBand, Container, Eyebrow, QuestionsBlock, Section } from '@/components/site/section'

export const metadata: Metadata = {
  title: 'For restaurants',
  description:
    'Take orders, run a kitchen display, draw delivery areas, print table labels and withdraw to your bank account. See how FoodBase works for restaurants.',
  alternates: { canonical: 'https://foodbase.ng/for-restaurants' },
  openGraph: {
    url: 'https://foodbase.ng/for-restaurants',
    title: 'For restaurants | FoodBase',
    description:
      'Take orders, run a kitchen display, draw delivery areas, print table labels and withdraw to your bank account.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'For restaurants | FoodBase',
    description:
      'Take orders, run a kitchen display, draw delivery areas, print table labels and withdraw to your bank account.',
  },
}

const groups = [
  {
    title: 'Orders and kitchen',
    points: [
      'Orders land in the dashboard the moment they are paid.',
      'A sound plays on the kitchen screen so nobody misses one.',
      'Move an order from preparing to ready in one tap.',
      'Cancel an order that cannot be made.',
    ],
  },
  {
    title: 'Menu',
    points: [
      'Categories, dishes and drinks, each with a price and a photo.',
      'Extras with their own prices, per dish.',
      'Discounts on a dish or a whole order.',
      'Popular dishes, to put the best sellers first.',
    ],
  },
  {
    title: 'Delivery and dine-in',
    points: [
      'Draw each delivery area on a map: a radius, a shape, or a drive time.',
      'A fee per area, a minimum order, and free delivery above an amount you set.',
      'Set a kitchen prep time so the customer sees an honest estimate.',
      'Table labels for dine-in, with a QR code you can print for each table.',
    ],
  },
  {
    title: 'Money',
    points: [
      'Pending and available balances, always visible.',
      'Payments settle at 5:00 AM, on the rule below.',
      `Withdrawals to your bank account: the first ${FREE_WITHDRAWALS_PER_MONTH} each calendar month are free, then ₦${OVERAGE_FEE_NGN.toLocaleString('en-NG')} each.`,
      `The minimum withdrawal is ₦${MIN_WITHDRAWAL_NGN.toLocaleString('en-NG')}.`,
      'Refunds, with your PIN before any money leaves.',
    ],
  },
]

const startSteps = [
  'Open accounts.foodbase.ng/sign-up/restaurant.',
  'Fill in your account: first name, last name, email, phone and password.',
  'Fill in the restaurant: its name, its web address, and the city and state the kitchen is in.',
  'Accept the Terms of Service and the Privacy Notice. We record the date and the version you accepted.',
  'Your account is active straight away. There is no approval queue.',
  'Add your menu, opening hours, delivery areas and bank details, then publish.',
]

export default function ForRestaurantsPage() {
  return (
    <>
      <section className="bg-paper pb-10 pt-10 md:pb-14 md:pt-16">
        <Container>
          <Eyebrow>For restaurants</Eyebrow>
          <h1 className="mt-3 max-w-[24ch] type-display text-ink">
            Every order, every naira, on one screen.
          </h1>
          <p className="mt-4 max-w-[52ch] type-body text-ink-muted">
            FoodBase gives a Nigerian restaurant the till, the kitchen, the delivery map and the
            payouts in one place.
          </p>
        </Container>
      </section>

      <Section tone="surface">
        <h2 className="type-h1 text-ink">What you get</h2>
        <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-x-16 md:gap-y-12">
          {groups.map((group) => (
            <div key={group.title}>
              <h3 className="type-h3 text-ink">{group.title}</h3>
              <ul className="mt-3 space-y-2">
                {group.points.map((point) => (
                  <li key={point} className="flex gap-3 type-body text-ink-muted">
                    <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <AppScreenshot
          name="kitchen-display"
          alt="The FoodBase kitchen display: new, preparing and ready orders as tickets."
          className="mt-12"
        />
      </Section>

      <Section id="how-to-start">
        <div className="grid gap-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-16">
          <h2 className="type-h1 text-ink">How to start</h2>
          <div>
            <ol className="space-y-5">
              {startSteps.map((step, index) => (
                <li key={step} className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className="font-display text-2xl leading-8 text-brand-400 tnum"
                  >
                    {index + 1}
                  </span>
                  <p className="type-body text-ink">{step}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 type-body text-ink-muted">
              There are no documents to upload at sign-up. Bank details go in later, from Finance,
              and the PIN that authorises withdrawals is set from Security.
            </p>
          </div>
        </div>
      </Section>

      <Section tone="surface">
        <div className="grid gap-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-16">
          <h2 className="type-h1 text-ink">What it costs</h2>
          <div>
            <ul className="space-y-3 type-body text-ink">
              <li>Customers pay a service fee per order. It is added at checkout, before payment.</li>
              <li>You receive the price of your items.</li>
              <li>Delivery fees are yours to set, area by area.</li>
              <li>
                Payments settle at 5:00 AM. Money paid Monday to Thursday is available the next
                morning; money paid Friday to Sunday is available on Monday.
              </li>
              <li>
                The first {FREE_WITHDRAWALS_PER_MONTH} withdrawals each calendar month are free, then
                ₦{OVERAGE_FEE_NGN.toLocaleString('en-NG')} each. Minimum withdrawal is ₦
                {MIN_WITHDRAWAL_NGN.toLocaleString('en-NG')}.
              </li>
            </ul>
            <p className="mt-6 type-small">
              <Link
                href="/pricing"
                className="text-brand-700 underline underline-offset-4 hover:text-brand-800"
              >
                See the full pricing page
              </Link>
            </p>
          </div>
        </div>
      </Section>

      <QuestionsBlock items={restaurantFaq} idPrefix="restaurants" />

      <ClosingBand
        heading="Open your restaurant on FoodBase"
        sentence="Fill one short form, then add your menu. The account is active as soon as you finish."
        href={accountsUrl('/sign-up/restaurant')}
        cta="Open a restaurant"
      />
    </>
  )
}
