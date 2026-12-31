'use client'

import { useState } from 'react'
import Link from 'next/link'
import { List } from '@phosphor-icons/react/dist/ssr'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { siteNav } from '@/lib/site/content'

/**
 * The menu on a phone.
 *
 * A bottom sheet, because a side drawer on a 360 px screen leaves a strip of
 * dead page beside it. Radix's dialog gives the three things this needs and
 * that are easy to get wrong by hand: focus is trapped while it is open, Escape
 * closes it, and focus returns to the button afterwards. Every target is at
 * least 44 px tall.
 */
export function SiteMobileMenu({
  signedIn,
  accountHref,
  signInHref,
  openRestaurantHref,
}: {
  signedIn: boolean
  accountHref: string
  signInHref: string
  openRestaurantHref: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Menu"
          className="grid size-11 place-items-center rounded-[8px] border border-line-strong bg-surface text-ink hover:bg-brand-50 md:hidden"
        >
          <List size={20} aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="bg-paper pb-[max(20px,env(safe-area-inset-bottom))]">
        <SheetHeader className="text-left">
          <SheetTitle className="type-h3">Menu</SheetTitle>
          <SheetDescription className="type-small text-ink-muted">
            Order food, or open your own restaurant.
          </SheetDescription>
        </SheetHeader>

        <nav aria-label="Main" className="mt-4 flex flex-col">
          {siteNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center border-b border-line type-body font-medium text-ink"
            >
              {item.label}
            </Link>
          ))}
          {signedIn ? (
            <Link
              href={accountHref}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center border-b border-line type-body font-medium text-ink"
            >
              My account
            </Link>
          ) : (
            <Link
              href={signInHref}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center border-b border-line type-body font-medium text-ink"
            >
              Sign in
            </Link>
          )}
        </nav>

        <Button asChild size="lg" className="mt-5 w-full">
          <a href={openRestaurantHref} onClick={() => setOpen(false)}>
            Open a restaurant
          </a>
        </Button>
      </SheetContent>
    </Sheet>
  )
}
