'use client'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import type { FaqItem } from '@/lib/site/faq'

/**
 * The questions block.
 *
 * One item open at a time, the first closed so the page does not jump. The
 * trigger is the whole row, which is already a 44 px target at this type size.
 * Radix handles the button semantics, the aria-expanded state and the keyboard
 * keys, so this file is only the look.
 */
export function FaqAccordion({ items, idPrefix }: { items: FaqItem[]; idPrefix: string }) {
  return (
    <Accordion type="single" collapsible className="border-t border-line">
      {items.map((item, index) => (
        <AccordionItem key={item.question} value={`${idPrefix}-${index}`} className="border-line">
          <AccordionTrigger className="min-h-11 py-4 text-left type-body font-medium text-ink hover:no-underline">
            {item.question}
          </AccordionTrigger>
          <AccordionContent className="pb-5 type-body text-ink-muted">
            {item.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
