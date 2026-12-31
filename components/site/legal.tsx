import type { ReactNode } from 'react'
import { Container, Eyebrow } from './section'

/**
 * The legal pages' frame.
 *
 * Same shape on all four: a title, the date the text was last deployed, a short
 * summary in a few bullets so a person can see the point of the page in ten
 * seconds, then numbered clauses. The summary is a summary, not a replacement:
 * the clauses are the policy.
 */

/** The deploy date. Evaluated once when the server loads this module. */
export const LAST_UPDATED = new Date()

/** "31 Dec 2026", the date style the rest of the site uses. */
export function formatUpdated(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0')
  const month = date.toLocaleString('en-GB', { month: 'short' })
  return `${day} ${month} ${date.getFullYear()}`
}

export function LegalPage({
  title,
  description,
  summary,
  children,
}: {
  title: string
  description: string
  summary: string[]
  children: ReactNode
}) {
  return (
    <>
      <section className="bg-paper pb-8 pt-10 md:pb-10 md:pt-16">
        <Container>
          <Eyebrow>Legal</Eyebrow>
          <h1 className="mt-3 type-display text-ink">{title}</h1>
          <p className="mt-3 type-small text-ink-muted">
            {description} Last updated {formatUpdated(LAST_UPDATED)}.
          </p>
        </Container>
      </section>

      <div className="border-t border-line bg-surface py-10 md:py-14">
        <Container>
          <div className="rounded-[14px] border border-line bg-paper p-5 md:p-6">
            <h2 className="type-h3 text-ink">In short</h2>
            <ul className="mt-3 space-y-2">
              {summary.map((line) => (
                <li key={line} className="flex gap-3 type-body text-ink-muted">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </div>

      <section className="bg-paper py-10 md:py-14">
        <Container>
          <div className="max-w-[68ch]">{children}</div>
        </Container>
      </section>
    </>
  )
}

/** One numbered clause. The number is part of the heading so it can be cited. */
export function Clause({
  n,
  title,
  children,
}: {
  n: number
  title: string
  children: ReactNode
}) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="type-h3 text-ink">
        {n}. {title}
      </h2>
      <div className="mt-2 space-y-3 type-body text-ink-muted">{children}</div>
    </section>
  )
}

/** A plain list inside a clause. */
export function Points({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-300" />
          {item}
        </li>
      ))}
    </ul>
  )
}
