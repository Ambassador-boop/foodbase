import type { Metadata } from 'next'
import { Clause, LegalPage, Points } from '@/components/site/legal'
import { hasContactDetails, ownerFacts } from '@/lib/site/content'

export const metadata: Metadata = {
  title: 'Refund Policy',
  description:
    'How an order refund works on FoodBase: who issues it, how much can be refunded, what is not refundable, and how long it takes to reach you.',
  alternates: { canonical: 'https://foodbase.ng/refund-policy' },
  openGraph: {
    url: 'https://foodbase.ng/refund-policy',
    title: 'Refund Policy | FoodBase',
    description:
      'Who issues an order refund, how much can be refunded, what is not refundable, and how long it takes to reach you.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Refund Policy | FoodBase',
    description:
      'Who issues an order refund, how much can be refunded, what is not refundable, and how long it takes to reach you.',
  },
}

/**
 * Refunds, as the code issues them.
 *
 * The policy this replaces was about refunding a monthly or yearly
 * subscription, with a 14-day money-back guarantee and pro-rated months. There
 * is no subscription, so that policy described something the product cannot do.
 * This one describes fb_request_refund: the restaurant issues it, it goes back
 * to the payment method, the service fee stays with FoodBase, and only what the
 * restaurant received can be refunded.
 */
export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="Refund Policy"
      description="This policy covers refunds on an order placed through FoodBase."
      summary={[
        'The restaurant that took the order issues the refund. Ask them first.',
        'The money goes back to the card or account you paid with.',
        'The service fee is not refundable.',
        'You cannot be refunded more than the restaurant received for that order.',
      ]}
    >
      <Clause n={1} title="What this policy covers">
        <p>
          This policy covers a refund on an order placed through FoodBase. It does not cover a
          subscription, because FoodBase does not sell one. There is no plan to cancel and no monthly
          fee to refund.
        </p>
      </Clause>

      <Clause n={2} title="Who issues a refund">
        <p>
          The restaurant that took the order issues the refund, from its own dashboard. FoodBase
          provides the tool and moves the money; it does not decide whether your order was late,
          wrong or cold. If something is wrong with an order, tell the restaurant first.
        </p>
      </Clause>

      <Clause n={3} title="How much can be refunded">
        <p>
          The most that can be refunded on an order is what the restaurant received for it, less
          anything already refunded on that order. The service fee is not part of the restaurant&apos;s
          money, so it is not refundable.
        </p>
        <p>
          A refund can be for part of an order. Two partial refunds on the same order cannot add up
          to more than the refundable amount.
        </p>
      </Clause>

      <Clause n={4} title="When a refund cannot be issued">
        <Points
          items={[
            'The payment was never completed, so there is nothing to send back.',
            'The order has already been refunded in full.',
            'The amount asked for is more than is left to refund on that order.',
            'The restaurant does not have enough money in its balance to cover the refund at that moment.',
          ]}
        />
        <p>
          In each case the restaurant is told why, and can try again once the reason is gone.
        </p>
      </Clause>

      <Clause n={5} title="How long it takes">
        <p>
          Once the restaurant issues the refund, it is sent to our payment provider straight away.
          The provider and then your bank decide when the money appears on your statement; that
          usually takes a few working days and can take longer. FoodBase cannot speed up your bank.
        </p>
      </Clause>

      <Clause n={6} title="If a refund fails">
        <p>
          If the payment provider rejects the refund, it is marked as failed and the amount is put
          back where it came from, so the restaurant can try again. If the provider cannot be reached,
          the refund stays pending until it answers. Nothing is lost; a refund is only marked
          complete when the provider confirms it.
        </p>
      </Clause>

      <Clause n={7} title="Changes to this policy">
        <p>
          FoodBase may change this policy. The current version is on this page, with the date it
          changed at the top. A refund already issued is not affected by a later change.
        </p>
      </Clause>

      {hasContactDetails() ? (
        <Clause n={8} title="Contact">
          <p>Questions about a refund:</p>
          <Points
            items={[
              ownerFacts.companyName ? ownerFacts.companyName : 'FoodBase',
              ownerFacts.address ? ownerFacts.address : '',
              ownerFacts.supportEmail ? `Email: ${ownerFacts.supportEmail}` : '',
              ownerFacts.phone ? `Phone: ${ownerFacts.phone}` : '',
            ].filter(Boolean)}
          />
        </Clause>
      ) : null}
    </LegalPage>
  )
}
