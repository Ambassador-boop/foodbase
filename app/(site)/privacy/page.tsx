import type { Metadata } from 'next'
import { Clause, LegalPage, Points } from '@/components/site/legal'
import { hasContactDetails, ownerFacts } from '@/lib/site/content'

export const metadata: Metadata = {
  title: 'Privacy Notice',
  description:
    'What FoodBase collects, what it is used for, how long it is kept, who it is shared with, and the choices you have.',
  alternates: { canonical: 'https://foodbase.ng/privacy' },
  openGraph: {
    url: 'https://foodbase.ng/privacy',
    title: 'Privacy Notice | FoodBase',
    description:
      'What FoodBase collects, what it is used for, how long it is kept, who it is shared with, and the choices you have.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Privacy Notice | FoodBase',
    description:
      'What FoodBase collects, what it is used for, how long it is kept, who it is shared with, and the choices you have.',
  },
}

/**
 * The privacy notice.
 *
 * Same eleven subjects, same meaning, plainer words. Two clauses were corrected
 * against the code: the security clause no longer claims encryption at rest,
 * audits and penetration testing (none of which the product does), and the
 * cookies clause now describes the cookies the site actually sets instead of
 * advertising and marketing cookies it does not. Both are listed in the batch
 * report beside the old wording. The payment provider is no longer named.
 */
export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Notice"
      description="This notice explains how FoodBase handles personal information."
      summary={[
        'We collect what you type in: your account details, your restaurant, and your orders.',
        'We use it to run your account, take and settle payments, and keep the service working.',
        'We do not sell personal information.',
        'You can ask to see, correct or delete what we hold about you.',
      ]}
    >
      <Clause n={1} title="What we collect">
        <p>
          FoodBase (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) handles personal information so
          the service works. This notice explains what we collect, what we do with it, and what
          choices you have. If you do not agree with it, please do not use the service.
        </p>
        <p>We collect information in three ways.</p>
        <p>
          <strong className="text-ink">What you give us.</strong> When you register we collect your
          name, email address, phone number, business name, address and payment information, and
          anything else you choose to send. When you use the service we collect what belongs to your
          restaurant: menu items, prices, customer details on an order, order details and payment
          records.
        </p>
        <p>
          <strong className="text-ink">What is collected automatically.</strong> When you use the
          service we collect some information about your device and how you use it: IP address,
          browser type, operating system, the pages you visit, how long you spend on them, the page
          you arrived from, and device identifiers. We use cookies and similar technologies for this.
        </p>
        <p>
          <strong className="text-ink">What others tell us.</strong> We may receive information from
          our payment provider, from analytics providers and from other service partners. That
          information helps us run the service and prevent fraud. We use it only in line with their
          terms and this notice.
        </p>
      </Clause>

      <Clause n={2} title="What we use it for">
        <Points
          items={[
            'To provide, maintain and improve the service.',
            'To process a transaction and send the information that belongs to it.',
            'To send promotional messages, with your consent.',
            'To answer your questions and support you.',
            'To understand how the service is used and improve it.',
            'To meet a legal obligation and enforce our agreements.',
            'To detect, prevent and address fraud and technical problems.',
            'To personalise your experience and show you relevant content.',
          ]}
        />
      </Clause>

      <Clause n={3} title="How long we keep it">
        <p>
          We keep personal information for as long as the service needs it and for the purposes in
          this notice. Account information is kept while the account exists and for a reasonable
          period afterwards, to meet legal obligations. Transaction records are kept for at least 7
          years, as financial rules require. You can ask us to delete your information at any time,
          subject to those retention rules.
        </p>
      </Clause>

      <Clause n={4} title="Who we share it with">
        <p>We do not sell personal information. We share it only in these cases:</p>
        <Points
          items={[
            'With service providers who help us run the platform.',
            'With our payment provider, to process a transaction.',
            'Where the law requires it, or to protect our legal rights.',
            'As part of a merger, an acquisition or a sale of assets.',
            'With you, when you have given explicit consent for a specific purpose.',
          ]}
        />
      </Clause>

      <Clause n={5} title="Security">
        <p>
          Every connection to FoodBase uses HTTPS. Card numbers are typed on the payment page and are
          handled by our payment provider; FoodBase does not receive or store a card number.
          Sensitive actions on a restaurant account, such as a withdrawal, a refund, a bank detail
          change or a password change, need the account PIN. Sensitive actions are written to an
          audit log, and sessions can be reviewed and ended from the account.
        </p>
        <p>
          No method of sending information is completely secure, and we cannot promise absolute
          security. You are responsible for keeping your account credentials confidential. The
          security page sets out the detail.
        </p>
      </Clause>

      <Clause n={6} title="Your rights">
        <p>Depending on where you live, you may have the right to:</p>
        <Points
          items={[
            'See the personal information we hold about you.',
            'Have information that is wrong corrected.',
            'Ask for your information to be deleted.',
            'Opt out of marketing messages.',
            'Receive your information in a portable format.',
            'Withdraw consent at any time.',
            'Complain to a data protection authority.',
          ]}
        />
      </Clause>

      <Clause n={7} title="Sending information to other countries">
        <p>
          Your information may be transferred to, stored in and processed in a country other than the
          one you live in. Those countries may have different data protection laws. By using
          FoodBase, you consent to that transfer.
        </p>
      </Clause>

      <Clause n={8} title="Children">
        <p>
          FoodBase is not meant for anyone under 18. We do not knowingly collect information from a
          child under 18. If we learn that we have, we will delete it and close the account.
        </p>
      </Clause>

      <Clause n={9} title="Cookies">
        <p>
          We use two cookies. The first keeps you signed in; without it you cannot use an account.
          The second remembers which of your accounts you are acting as, when you hold more than one.
          We do not set advertising or marketing cookies.
        </p>
        <p>
          You can control cookies in your browser, but turning off the session cookie stops you from
          signing in.
        </p>
      </Clause>

      <Clause n={10} title="Links to other sites">
        <p>
          FoodBase may link to another website. We are not responsible for how that website handles
          privacy. Read its privacy policy before you give it your information.
        </p>
      </Clause>

      {hasContactDetails() ? (
        <Clause n={11} title="Contact">
          <p>Questions about this notice:</p>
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
