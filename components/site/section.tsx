import type { ReactNode } from 'react'
import { FaqAccordion } from './faq-accordion'
import type { FaqItem } from '@/lib/site/faq'

/**
 * A page section, and the two small pieces every page needs.
 *
 * The rhythm is one thing: a container at 1152 px, 64 px of air above and
 * below on a phone, 96 px on a desktop. Nothing here is a card, a gradient or
 * a shape; the page is text on paper with rules between the sections.
 */

export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>
}

export function Section({
  children,
  id,
  className = '',
  tone = 'paper',
}: {
  children: ReactNode
  id?: string
  className?: string
  tone?: 'paper' | 'surface' | 'brand'
}) {
  const background =
    tone === 'surface' ? 'bg-surface' : tone === 'brand' ? 'bg-brand-700 text-brand-50' : 'bg-paper'
  const border = tone === 'paper' ? 'border-t border-line' : ''
  return (
    <section id={id} className={`${background} ${border} py-16 md:py-24 ${className}`}>
      <Container>{children}</Container>
    </section>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="type-caption font-semibold uppercase tracking-[0.08em] text-ink-muted">{children}</p>
  )
}

/** A page's questions, plus the FAQPage data search engines read. */
export function QuestionsBlock({
  items,
  idPrefix,
  title = 'Questions',
}: {
  items: FaqItem[]
  idPrefix: string
  title?: string
}) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }

  return (
    <Section id="questions">
      <div className="grid gap-8 md:grid-cols-[280px_minmax(0,1fr)] md:gap-16">
        <h2 className="type-h2 text-ink">{title}</h2>
        <div>
          <FaqAccordion items={items} idPrefix={idPrefix} />
        </div>
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </Section>
  )
}

/** The band every page ends on. */
export function ClosingBand({
  heading,
  sentence,
  href,
  cta,
}: {
  heading: string
  sentence: string
  href: string
  cta: string
}) {
  return (
    <section className="bg-brand-700 py-16 text-brand-50 md:py-20">
      <Container>
        <div className="max-w-2xl">
          <h2 className="type-h1 text-brand-50">{heading}</h2>
          <p className="mt-3 type-body text-brand-100">{sentence}</p>
          <a
            href={href}
            className="mt-6 inline-flex h-13 items-center justify-center rounded-[8px] bg-brand-100 px-6 type-body font-medium text-brand-800 hover:bg-white"
          >
            {cta}
          </a>
        </div>
      </Container>
    </section>
  )
}
