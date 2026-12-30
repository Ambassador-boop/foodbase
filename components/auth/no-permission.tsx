import Link from 'next/link'
import { Logo } from '@/components/brand/logo'
import { adminHref } from '@/lib/links'

/**
 * The 403 for an admin whose role does not cover a section.
 *
 * Deliberately separate from AccessDenied: this person is in the right place and
 * signed in as the right role, they simply do not have this part. The navigation
 * hides it, and this is what the server says when they arrive anyway.
 */
export function NoPermission({ adminRole, permission }: { adminRole: string; permission: string }) {
  return (
    <div className="dash-surface flex min-h-screen flex-col items-center justify-center bg-[var(--dash-cream)] px-5 py-16">
      <Logo variant="mark" size={40} tone="brown" />
      <p className="mt-6 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--dash-ink-4)]">403</p>
      <h1 className="dash-display mt-2 text-center text-[30px] leading-tight text-[var(--dash-ink-1)]">
        Your admin role does not include this
      </h1>
      <p className="mt-3 max-w-[46ch] text-center text-[13.5px] leading-relaxed text-[var(--dash-ink-3)]">
        You are signed in as {adminRole}, and this section needs the {permission} permission. An owner can grant it.
      </p>
      <Link
        href={adminHref('/')}
        className="mt-7 inline-flex h-11 items-center justify-center rounded-[8px] border border-[var(--dash-line-strong)] bg-white px-5 text-[13.5px] font-medium text-[var(--dash-ink-1)] hover:bg-[var(--dash-surface-sunken)]"
      >
        Back to the overview
      </Link>
    </div>
  )
}
