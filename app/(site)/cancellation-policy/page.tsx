import type { Metadata } from 'next'
import { Clause, LegalPage, Points } from '@/components/site/legal'
import { hasContactDetails, ownerFacts } from '@/lib/site/content'

export const metadata: Metadata = {
  title: 'Cancellation Policy',
  description:
    'How cancelling works on FoodBase: there is no plan to cancel, how an order is cancelled, what happens to money in flight, and when an account is closed.',
  alternates: { canonical: 'https://foodbase.ng/cancellation-policy' },
  openGraph: {
    url: 'https://foodbase.ng/cancellation-policy',
    title: 'Cancellation Policy | FoodBase',
    description:
      'There is no plan to cancel, how an order is cancelled, what happens to money in flight, and when an account is closed.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cancellation Policy | FoodBase',
    description:
      'There is no plan to cancel, how an order is cancelled, what happens to money in flight, and when an account is closed.',
  },
}

/**
 * Cancellation, as the product actually works.
 *
 * The policy this replaces described cancelling a monthly or yearly
 * subscription from Settings, Billing, Subscription, with pro-rated refunds, a
 * 30-day annual refund window and Enterprise wind-down terms. None of that
 * exists. What does exist: an order can be cancelled by the restaurant, a
 * refund follows if it was paid, and money already earned stays withdrawable.
 * There is no self-service account closing in the code, and the owner gave no
 * support address, so this page does not tell anyone to write to an address
 * that does not exist. That gap is in the batch report.
 */
export default function CancellationPolicyPage() {
  return (
    <LegalPage
      title="Cancellation Policy"
      description="This policy covers cancelling an order and closing an account on FoodBase."
      summary={[
        'There is no subscription, so there is nothing to cancel and no cancellation fee.',
        'A restaurant can cancel an order from its dashboard; if it was paid, the restaurant refunds it.',
        'Money already earned stays in your balance and can still be withdrawn.',
        'An account is closed by the FoodBase team, not from a button in settings.',
      ]}
    >
      <Clause n={1} title="There is no plan to cancel">
        <p>
          FoodBase does not sell a subscription or a plan, so there is no billing cycle to stop and
          no cancellation fee to pay. If you stop using the service, nothing further is charged.
        </p>
      </Clause>

      <Clause n={2} title="Cancelling an order">
        <p>
          The restaurant cancels an order from its dashboard. A customer cannot cancel a paid order
          from the app, so ask the restaurant as soon as something changes. If the order was paid,
          the restaurant issues the refund, and the refund policy sets out how that works.
        </p>
        <p>
          A cancelled order keeps its record, so both sides can still see what happened.
        </p>
      </Clause>

      <Clause n={3} title="Your money when you stop">
        <Points
          items={[
            'Money that has not settled yet becomes available at 5:00 AM on the day the settlement rule gives.',
            'Money already available stays in your balance and can still be withdrawn to your bank account.',
            'Withdrawal fees and the minimum withdrawal still apply, and are on the pricing page.',
          ]}
        />
      </Clause>

      <Clause n={4} title="Your data when you stop">
        <p>
          Nothing is deleted the moment you stop using the service. Your menu, your orders and your
          records stay as they are, so you can come back and carry on. We keep restaurant data for 90
          days after an account is closed, so it can be restored; after that it may be deleted.
        </p>
      </Clause>

      <Clause n={5} title="Closing an account">
        <p>
          Closing an account is handled by the FoodBase team. There is no self-service close yet, and
          this page will name the way to ask for one as soon as there is one. Before an account is
          closed, withdraw any available balance.
        </p>
      </Clause>

      <Clause n={6} title="When FoodBase closes an account">
        <p>FoodBase may close an account for:</p>
        <Points
          items={[
            'A breach of the terms of service or of acceptable use.',
            'Fraud, or misuse of the platform.',
            'Illegal activity or illegal content.',
            'Repeated harassment of FoodBase staff.',
          ]}
        />
        <p>
          Where an account is closed for one of these reasons, we will say why in writing and explain
          how to appeal.
        </p>
      </Clause>

      <Clause n={7} title="Changes to this policy">
        <p>
          FoodBase may change this policy. The current version is on this page, with the date it
          changed at the top.
        </p>
      </Clause>

      {hasContactDetails() ? (
        <Clause n={8} title="Contact">
          <p>Questions about a cancellation:</p>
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
