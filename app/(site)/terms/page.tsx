import type { Metadata } from 'next'
import { Clause, LegalPage, Points } from '@/components/site/legal'
import { hasContactDetails, ownerFacts } from '@/lib/site/content'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'The terms for using FoodBase: what the platform does, how orders and payments work, what you may not do, and which law applies.',
  alternates: { canonical: 'https://foodbase.ng/terms' },
  openGraph: {
    url: 'https://foodbase.ng/terms',
    title: 'Terms of Service | FoodBase',
    description:
      'What the platform does, how orders and payments work, what you may not do, and which law applies.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Terms of Service | FoodBase',
    description:
      'What the platform does, how orders and payments work, what you may not do, and which law applies.',
  },
}

/**
 * The terms, in the same order and with the same meaning as the version they
 * replace. Clause 12 (payment terms) is the one that had to be rewritten: the
 * old text billed a monthly or yearly subscription, and there is no
 * subscription. Clause 14 of the old text (a 99.9% uptime promise with service
 * credits) is gone, because nothing in the product measures or pays it. Both
 * changes are listed in the batch report with the old wording beside the new.
 */
export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      description="These terms cover the use of foodbase.ng, accounts.foodbase.ng, dash.foodbase.ng, admin.foodbase.ng and app.foodbase.ng."
      summary={[
        'FoodBase is a platform. The restaurant makes the food, sets its prices and its delivery fee.',
        'You pay on the payment page. FoodBase never sees or keeps your card number.',
        'Do not use the service to defraud anyone, break the law, or attack the platform.',
        'Nigerian law applies, and the courts of Lagos decide any dispute.',
      ]}
    >
      <Clause n={1} title="Accepting these terms">
        <p>
          By using FoodBase you agree to these terms. If you do not agree, do not use the service. We
          may change these terms; the current version is always on this page, and the date above
          says when it changed. Continuing to use the service after a change means you accept the
          new version.
        </p>
      </Clause>

      <Clause n={2} title="Using the site">
        <p>
          You may view and use the material on FoodBase for your own use of the service. This is
          permission to use it, not a transfer of ownership. Under this permission you may not:
        </p>
        <Points
          items={[
            'Copy or modify the material, except as the service itself allows.',
            'Use the material for a commercial purpose or a public display that is not part of using the service.',
            'Decompile or reverse engineer any software on FoodBase.',
            'Remove a copyright or other proprietary notice from the material.',
            'Move the material to another person or mirror it on another server.',
            'Use the material for an illegal purpose or in breach of any law.',
            'Harass anyone, or cause distress or inconvenience to anyone.',
            'Send obscene or offensive content.',
            'Disrupt the normal flow of a conversation on the site.',
          ]}
        />
      </Clause>

      <Clause n={3} title="No warranty">
        <p>
          The material on FoodBase is provided as it is. FoodBase makes no warranty, express or
          implied, and disclaims every other warranty, including any implied warranty of
          merchantability, fitness for a particular purpose, or non-infringement of intellectual
          property. FoodBase does not warrant the accuracy, the likely results or the reliability of
          the material on this site, or of any site it links to.
        </p>
      </Clause>

      <Clause n={4} title="Limit of liability">
        <p>
          FoodBase and its suppliers are not liable for any damages arising from the use of, or the
          inability to use, the material on FoodBase. That includes loss of data, loss of profit and
          business interruption, even if FoodBase or an authorised representative was told, in
          writing or verbally, that such damage was possible. Where the law does not allow this
          exclusion, FoodBase&apos;s liability is limited to the amount you paid for the service.
        </p>
      </Clause>

      <Clause n={5} title="Accuracy of what is on the site">
        <p>
          Material on FoodBase may contain technical, typographical or photographic errors. FoodBase
          does not warrant that any of it is accurate, complete or current. FoodBase may change the
          material at any time without notice, and makes no commitment to update it.
        </p>
      </Clause>

      <Clause n={6} title="Links to other sites">
        <p>
          FoodBase has not reviewed every site linked from its pages and is not responsible for the
          content of those sites. A link is not an endorsement. Using a linked site is at your own
          risk.
          {ownerFacts.supportEmail
            ? ` If you think a linked site holds inappropriate content, write to ${ownerFacts.supportEmail}.`
            : ''}
        </p>
      </Clause>

      <Clause n={7} title="Changes to these terms">
        <p>
          FoodBase may revise these terms at any time without notice. By using this site you agree to
          the version in force at the time. We will tell users about a material change by email or by
          a clear notice on the site, and continuing to use the service after that notice means you
          accept the new terms.
        </p>
      </Clause>

      <Clause n={8} title="Governing law">
        <p>
          These terms are governed by the laws of Nigeria, and you submit to the exclusive
          jurisdiction of the courts in Lagos, Nigeria.
        </p>
      </Clause>

      <Clause n={9} title="Your account">
        <p>
          When you register for a FoodBase account you are responsible for keeping your password
          confidential and for everything done under your account. Do not let anyone else use it. If
          someone uses your account without your permission, tell us immediately. We are not liable
          for loss or damage caused by your failure to keep your credentials to yourself.
        </p>
      </Clause>

      <Clause n={10} title="Acceptable use">
        <p>
          Do not use FoodBase for an unlawful purpose, or in a way that damages, disables,
          overburdens or impairs the service. That includes:
        </p>
        <Points
          items={[
            'Harassing, threatening or defaming any person.',
            'Uploading files that contain a virus or malicious code.',
            'Trying to get into a system you have no permission to access.',
            'Fraud or misrepresentation of any kind.',
            'Posting content that breaches someone else\u2019s intellectual property.',
            'Spamming, or sending unsolicited messages.',
          ]}
        />
      </Clause>

      <Clause n={11} title="Who owns what">
        <p>
          Everything on FoodBase, including text, graphics, logos, images, audio, downloads and data
          compilations, belongs to FoodBase or to the suppliers it licenses it from, and is protected
          by copyright law. Using the material gives you no ownership of it. You may not reproduce,
          distribute, transmit or modify any of it without written permission from FoodBase.
        </p>
      </Clause>

      <Clause n={12} title="Payments">
        <p>
          A customer pays for an order on the payment page, before the order is prepared. The card or
          bank details are entered there and are handled by our payment provider; FoodBase does not
          receive or store a card number.
        </p>
        <p>
          The order total is the price of the items, plus the service fee, plus the delivery fee. The
          service fee and the delivery fee are shown before payment. The restaurant receives the
          price of its items.
        </p>
        <p>
          A restaurant is paid into the balance on its account. A payment becomes available at 5:00
          AM on the day the settlement rule gives for the day it was paid, and can then be withdrawn
          to the restaurant&apos;s bank account. Withdrawal fees and limits are on the pricing page.
        </p>
        <p>
          A refund is issued by the restaurant that took the order, and goes back to the method the
          customer paid with. The service fee is not refunded. The refund policy sets out the detail.
        </p>
      </Clause>

      <Clause n={13} title="No promise that the service never fails">
        <p>
          FoodBase provides the service as it is and as it is available. We do not guarantee that it
          will be uninterrupted, timely, secure or free of errors. We do not warrant that using it
          will meet your expectations, or that every error will be corrected.
        </p>
      </Clause>

      <Clause n={14} title="Suspending or ending an account">
        <p>
          FoodBase may suspend or end your account and your access immediately, without notice and
          without liability, if you breach these terms, or if we believe your conduct breaks the law
          or harms other users. When an account ends, your right to use the service ends with it.
        </p>
      </Clause>

      {hasContactDetails() ? (
        <Clause n={15} title="Contact">
          <p>Questions about these terms:</p>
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
