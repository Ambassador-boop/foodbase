import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { dashUrl, adminUrl, customerUrl, siteUrl } from '@/lib/links';
import type { Role } from '@/lib/permissions';

/**
 * The 403 screen for a signed-in person on the wrong host.
 *
 * Not a redirect: bouncing someone between hosts is how you build a loop. It
 * says which role they are signed in as, and links to every place they can
 * actually go. Server component, no client JavaScript.
 */
export function AccessDenied({ activeRole, where }: { activeRole: Role; where: string }) {
  const links: Array<{ label: string; href: string }> = [];
  if (activeRole === 'business_owner') links.push({ label: 'Your restaurant dashboard', href: dashUrl('/') });
  if (activeRole === 'admin') links.push({ label: 'The admin console', href: adminUrl('/') });
  if (activeRole === 'customer') links.push({ label: 'Restaurants near you', href: `${siteUrl('/restaurants/near-me')}` });
  links.push({ label: 'Your customer account', href: customerUrl('/') });

  return (
    <div className="dash-surface flex min-h-screen flex-col items-center justify-center bg-[var(--dash-cream)] px-5 py-16">
      <Logo variant="mark" size={40} tone="brown" />
      <p className="mt-6 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--dash-ink-4)]">403</p>
      <h1 className="dash-display mt-2 text-center text-[30px] leading-tight text-[var(--dash-ink-1)]">
        This is not your part of FoodBase
      </h1>
      <p className="mt-3 max-w-[46ch] text-center text-[13.5px] leading-relaxed text-[var(--dash-ink-3)]">
        You are signed in as {activeRole === 'admin' ? 'an admin' : activeRole === 'business_owner' ? 'a restaurant owner' : 'a customer'},
        and {where} belongs to a different role.
      </p>
      <ul className="mt-7 flex w-full max-w-[340px] flex-col gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="flex h-11 items-center justify-center rounded-[8px] border border-[var(--dash-line-strong)] bg-white text-[13.5px] font-medium text-[var(--dash-ink-1)] transition-colors hover:bg-[var(--dash-surface-sunken)]"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
