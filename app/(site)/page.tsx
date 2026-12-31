import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { accountsUrl } from '@/lib/links'
import { homeFaq } from '@/lib/site/faq'
import { photos } from '@/lib/site/images'
import { site } from '@/lib/site/content'
import { AppScreenshot } from '@/components/site/app-screenshot'
import { HeroSearch } from '@/components/site/hero-search'
import { ClosingBand, Container, QuestionsBlock, Section } from '@/components/site/section'

export const metadata: Metadata = {
  title: 'FoodBase: order food from restaurants near you',
  description:
    'Find restaurants near you and order for delivery or dine-in. Restaurants run orders, menu, kitchen, delivery and payouts from one dashboard.',
  alternates: { canonical: 'https://foodbase.ng' },
  openGraph: {
    type: 'website',
    url: 'https://foodbase.ng',
    siteName: site.name,
    title: 'FoodBase: order food from restaurants near you',
    description:
      'Find restaurants near you and order for delivery or dine-in. Restaurants run orders, menu, kitchen, delivery and payouts from one dashboard.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FoodBase: order food from restaurants near you',
    description:
      'Find restaurants near you and order for delivery or dine-in. Restaurants run orders, menu, kitchen, delivery and payouts from one dashboard.',
  },
}

const steps = [
  {
    title: 'Find a restaurant',
    text: 'Search by address or use your location.',
  },
  {
    title: 'Choose your food',
    text: 'Add items and extras, and see every fee before you pay.',
  },
  {
    title: 'Pay and follow your order',
    text: 'Pay online and watch your order move from preparing to ready.',
  },
]

const dashboardPoints = [
  'Orders arrive with a sound alert.',
  'A kitchen display for the line.',
  'Menu with extras and discounts.',
  'Delivery areas drawn on a map.',
  'Table labels for dine-in.',
  'Balances, settlements and withdrawals to your bank account.',
  'Refunds.',
]

export default function HomePage() {
  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: site.name,
    url: site.origin,
    logo: `${site.origin}/brand/png/foodbase-mark-512.png`,
  }

  return (
    <>
      {/* 1. Hero */}
      <section className="bg-paper pb-12 pt-10 md:pb-16 md:pt-16">
        <Container>
          <h1 className="type-display max-w-[20ch] text-ink">Good food, ordered in a minute.</h1>
          <p className="mt-4 max-w-[48ch] type-body text-ink-muted">
            Find restaurants near you and order for delivery or dine-in.
          </p>
          <HeroSearch />
          <p className="mt-1 type-small">
            <Link
              href="/for-restaurants"
              className="text-ink-muted underline underline-offset-4 hover:text-brand-700"
            >
              Own a restaurant? Open yours on FoodBase.
            </Link>
          </p>
        </Container>
      </section>

      {/* 2. Photo band */}
      <div className="border-t border-line bg-paper pb-12 md:pb-16">
        <Container>
          <ul className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {photos.map((photo, index) => (
              <li key={photo.id} className="w-[72%] shrink-0 snap-start sm:w-auto">
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  width={photo.width}
                  height={photo.height}
                  sizes="(min-width: 640px) 33vw, 72vw"
                  priority={index === 0}
                  className="aspect-[4/5] w-full rounded-[14px] object-cover"
                />
              </li>
            ))}
          </ul>
        </Container>
      </div>

      {/* 3. How ordering works */}
      <Section id="how-it-works">
        <h2 className="type-h1 text-ink">How ordering works</h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-4 md:block">
              <span
                aria-hidden="true"
                className="font-display text-5xl leading-none text-brand-300 tnum md:text-6xl"
              >
                {index + 1}
              </span>
              <div className="md:mt-4">
                <h3 className="type-h3 text-ink">{step.title}</h3>
                <p className="mt-2 type-body text-ink-muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {/* 4. For restaurants */}
      <Section id="restaurants" tone="surface">
        <div className="grid gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <h2 className="type-h1 text-ink">Run your restaurant from one screen.</h2>
            <p className="mt-4 type-body text-ink-muted">
              Orders, the kitchen, the menu, delivery and the money all sit on one dashboard. Nothing
              is spread across three apps and a notebook.
            </p>
            <p className="mt-4 type-body text-ink-muted">
              The kitchen has its own screen, so the line reads tickets instead of shouting. The
              money side shows what has settled, what is waiting and what you can withdraw.
            </p>
            <ul className="mt-6 space-y-2">
              {dashboardPoints.map((point) => (
                <li key={point} className="flex gap-3 type-body text-ink">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" />
                  {point}
                </li>
              ))}
            </ul>
            <p className="mt-8">
              <Link
                href="/for-restaurants"
                className="inline-flex h-13 items-center justify-center rounded-[8px] bg-primary px-6 type-body font-medium text-primary-foreground hover:bg-brand-700"
              >
                See how it works
              </Link>
            </p>
          </div>
          <AppScreenshot
            name="dashboard-orders"
            alt="The FoodBase dashboard: today's orders with their status and totals."
          />
        </div>
      </Section>

      {/* 5. Fees in brief */}
      <Section>
        <div className="max-w-2xl">
          <h2 className="type-h2 text-ink">Fees in brief</h2>
          <p className="mt-4 type-body text-ink-muted">
            Customers pay a small service fee per order that is always shown before payment.
            Restaurants receive the full price of their items.
          </p>
          <p className="mt-3 type-small">
            <Link
              href="/pricing"
              className="text-brand-700 underline underline-offset-4 hover:text-brand-800"
            >
              See what things cost
            </Link>
          </p>
        </div>
      </Section>

      {/* 6. Questions */}
      <QuestionsBlock items={homeFaq} idPrefix="home" />

      {/* 7. Closing band */}
      <ClosingBand
        heading="Open your restaurant on FoodBase"
        sentence="Set up your menu, hours and bank account, then take your first order."
        href={accountsUrl('/sign-up/restaurant')}
        cta="Open a restaurant"
      />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organization) }}
      />
    </>
  )
}
