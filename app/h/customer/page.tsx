import Link from 'next/link'
import { siteUrl } from '@/lib/links'

/**
 * The first customer screen: the empty state and one way out of it.
 *
 * There are no orders to list yet, so this says so plainly instead of showing an
 * empty table. The real account is a later batch.
 */
export default function MyAccountPage() {
  return (
    <div className="mx-auto max-w-[560px]">
      <h1 className="dash-display text-[30px] leading-tight text-[var(--dash-ink-1)]">Your orders</h1>
      <div className="mt-6 rounded-[10px] border border-[var(--dash-line)] bg-white px-6 py-10 text-center">
        <p className="text-[14px] font-medium text-[var(--dash-ink-1)]">You have no orders yet</p>
        <p className="mx-auto mt-1.5 max-w-[38ch] text-[13px] leading-relaxed text-[var(--dash-ink-3)]">
          When you order from a restaurant, it appears here with its status and receipt.
        </p>
        <Link
          href={siteUrl('/restaurants/near-me')}
          className="mt-5 inline-flex h-11 items-center justify-center rounded-[8px] bg-[var(--dash-brown)] px-5 text-[13.5px] font-medium text-white transition-colors hover:bg-[var(--dash-brown-deep)]"
        >
          Find restaurants
        </Link>
      </div>
    </div>
  )
}
