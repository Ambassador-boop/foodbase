import type { Metadata } from 'next'
import Link from 'next/link'
import { unstable_cache } from 'next/cache'
import { formatNaira } from '@/lib/format'
import { calculateServiceFee, getServiceFeeConfig, type ServiceFeeConfig } from '@/lib/service-fee'
import {
  FREE_WITHDRAWALS_PER_MONTH,
  MIN_WITHDRAWAL_NGN,
  OVERAGE_FEE_NGN,
} from '@/lib/withdrawal-policy'
import { pricingFaq } from '@/lib/site/faq'
import { ClosingBand, Container, Eyebrow, QuestionsBlock, Section } from '@/components/site/section'
import { accountsUrl } from '@/lib/links'

/**
 * What things cost.
 *
 * The fee table is read from `service_fee_config` at request time and cached
 * for an hour, so the page can never drift from what checkout charges. Nothing
 * about the fee is written by hand here: the table, the rule and the worked
 * example all come from lib/service-fee.ts and the same configuration row.
 *
 * There are no plans in the product, so there is nothing on this page about
 * plans, tiers or a monthly price.
 */

export const revalidate = 3600

const naira = (value: number) => formatNaira(value, { decimals: 0 })

const loadFeeConfig = unstable_cache(
  async (): Promise<ServiceFeeConfig[]> => getServiceFeeConfig(),
  ['public-service-fee-config'],
  { revalidate: 3600, tags: ['service-fee-config'] },
)

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'What a FoodBase order costs: the service fee table, who sets the delivery fee, what a withdrawal costs and when your money becomes available.',
  alternates: { canonical: 'https://foodbase.ng/pricing' },
  openGraph: {
    url: 'https://foodbase.ng/pricing',
    title: 'Pricing | FoodBase',
    description:
      'The service fee table, who sets the delivery fee, what a withdrawal costs and when your money becomes available.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pricing | FoodBase',
    description:
      'The service fee table, who sets the delivery fee, what a withdrawal costs and when your money becomes available.',
  },
}

/** The rule, in words that match calculateServiceFee exactly. */
function feeRule(config: ServiceFeeConfig[]) {
  const sorted = [...config].sort((a, b) => a.tier_value - b.tier_value)
  const lowest = sorted[0]
  const highest = sorted[sorted.length - 1]
  // The one extra step the function applies: a tier at exactly ₦30,000 also adds
  // ₦100 for each further ₦10,000. It only exists when that tier exists.
  const stepped = sorted.some((tier) => tier.tier_value === 30000)
  return { lowest, highest, stepped }
}

export default async function PricingPage() {
  const config = await loadFeeConfig()
  const sorted = [...config].sort((a, b) => a.tier_value - b.tier_value)
  const { lowest, highest, stepped } = feeRule(config)

  // The worked example, from the same function checkout uses.
  const exampleItems = 6500
  const exampleDelivery = 500
  const exampleFee = calculateServiceFee(exampleItems, config)
  const exampleTotal = exampleItems + exampleFee + exampleDelivery

  return (
    <>
      <section className="bg-paper pb-10 pt-10 md:pb-14 md:pt-16">
        <Container>
          <Eyebrow>Pricing</Eyebrow>
          <h1 className="mt-3 type-display text-ink">Simple pricing</h1>
          <p className="mt-4 max-w-[52ch] type-body text-ink-muted">
            One service fee on an order, and a fee on a withdrawal. Both are shown before you
            commit to either.
          </p>
        </Container>
      </section>

      <Section>
        <div className="grid gap-12 md:grid-cols-2 md:gap-16">
          {/* Diners */}
          <div>
            <h2 className="type-h1 text-ink">For diners</h2>
            <p className="mt-4 type-body text-ink-muted">
              A service fee is added to each order at checkout, and it is always shown before you
              pay. It is a fixed amount that steps up with the size of the order, not a percentage.
            </p>

            <h3 className="mt-8 type-h3 text-ink">The fee today</h3>
            <table className="mt-3 w-full border-collapse text-left">
              <caption className="sr-only">
                Service fee by order size, read from the live configuration
              </caption>
              <thead>
                <tr className="border-b border-line-strong">
                  <th scope="col" className="py-2 type-small font-semibold text-ink">
                    Order
                  </th>
                  <th scope="col" className="py-2 text-right type-small font-semibold text-ink">
                    Service fee
                  </th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((tier) => (
                  <tr key={tier.id} className="border-b border-line">
                    <td className="py-2 type-body text-ink">
                      From {naira(Number(tier.tier_value))}
                    </td>
                    <td className="py-2 text-right type-body text-ink tnum">
                      {naira(Number(tier.service_fee))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 className="mt-8 type-h3 text-ink">How it is worked out</h3>
            <ul className="mt-3 space-y-2 type-body text-ink-muted">
              <li>
                Below {naira(Number(lowest.tier_value))} there is no service fee at all.
              </li>
              <li>
                From {naira(Number(lowest.tier_value))} the fee is the amount on the highest row
                the order reaches. An order of {naira(Number(lowest.tier_value))} pays{' '}
                {naira(Number(lowest.service_fee))}.
              </li>
              <li>
                {stepped
                  ? `Above ${naira(30000)} the fee is ${naira(Number(highest.service_fee))} plus ${naira(100)} for each further ${naira(10000)}.`
                  : `Above ${naira(Number(highest.tier_value))} the fee stays at ${naira(Number(highest.service_fee))}.`}
              </li>
              <li>
                The fee is not part of the restaurant&apos;s money, and it is not refunded when an
                order is refunded.
              </li>
            </ul>

            <h3 className="mt-8 type-h3 text-ink">Delivery</h3>
            <p className="mt-3 type-body text-ink-muted">
              Each restaurant sets its own delivery fee for each delivery area it draws. It is added
              at checkout, before you pay. A restaurant can also set a minimum order, or free
              delivery above an amount it chooses.
            </p>
          </div>

          {/* Restaurants */}
          <div>
            <h2 className="type-h1 text-ink">For restaurants</h2>
            <p className="mt-4 type-body text-ink-muted">
              You receive the price of your items. The service fee is paid by the customer on top of
              that, so it does not come out of your money.
            </p>

            <h3 className="mt-8 type-h3 text-ink">When the money is available</h3>
            <p className="mt-3 type-body text-ink-muted">
              A paid order is held as pending until settlement runs at 5:00 AM. Money paid Monday to
              Thursday becomes available the next morning. Money paid Friday, Saturday or Sunday
              becomes available on Monday morning. Once it is available you can withdraw it.
            </p>

            <h3 className="mt-8 type-h3 text-ink">Withdrawals</h3>
            <ul className="mt-3 space-y-2 type-body text-ink-muted">
              <li>
                The first {FREE_WITHDRAWALS_PER_MONTH} withdrawals in a calendar month are free.
              </li>
              <li>
                After that, each withdrawal costs {naira(OVERAGE_FEE_NGN)}, taken from the amount.
              </li>
              <li>The minimum withdrawal is {naira(MIN_WITHDRAWAL_NGN)}.</li>
              <li>The money goes to the bank account saved on your restaurant.</li>
            </ul>

            <h3 className="mt-8 type-h3 text-ink">A worked example</h3>
            <table className="mt-3 w-full border-collapse text-left">
              <caption className="sr-only">
                A worked example, calculated with the same function checkout uses
              </caption>
              <tbody>
                <tr className="border-b border-line">
                  <td className="py-2 type-body text-ink">Items</td>
                  <td className="py-2 text-right type-body text-ink tnum">{naira(exampleItems)}</td>
                </tr>
                <tr className="border-b border-line">
                  <td className="py-2 type-body text-ink">Service fee</td>
                  <td className="py-2 text-right type-body text-ink tnum">{naira(exampleFee)}</td>
                </tr>
                <tr className="border-b border-line">
                  <td className="py-2 type-body text-ink">Delivery, set by the restaurant</td>
                  <td className="py-2 text-right type-body text-ink tnum">{naira(exampleDelivery)}</td>
                </tr>
                <tr className="border-b border-line-strong">
                  <th scope="row" className="py-2 text-left type-body font-semibold text-ink">
                    The customer pays
                  </th>
                  <td className="py-2 text-right type-body font-semibold text-ink tnum">
                    {naira(exampleTotal)}
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="py-2 text-left type-body font-semibold text-ink">
                    The restaurant receives
                  </th>
                  <td className="py-2 text-right type-body font-semibold text-ink tnum">
                    {naira(exampleItems)}
                  </td>
                </tr>
              </tbody>
            </table>

            <p className="mt-8 type-small">
              <Link
                href="/for-restaurants"
                className="text-brand-700 underline underline-offset-4 hover:text-brand-800"
              >
                See what the dashboard does
              </Link>
            </p>
          </div>
        </div>
      </Section>

      <QuestionsBlock items={pricingFaq} idPrefix="pricing" title="Questions about fees" />

      <ClosingBand
        heading="Open your restaurant on FoodBase"
        sentence="Set your own delivery fees, and keep the price of your items."
        href={accountsUrl('/sign-up/restaurant')}
        cta="Open a restaurant"
      />
    </>
  )
}
