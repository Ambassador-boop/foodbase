import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { accountsHref } from '@/lib/links';
import { SessionList } from '@/components/auth/session-list';

export const metadata: Metadata = {
  title: 'Your sessions',
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = 'force-dynamic';

/**
 * accounts.foodbase.ng/security
 *
 * The signed-in person's sessions. The guard here is the page-level one: no
 * session, no list, and the sign-in form with a `next` back to this page.
 */
export default async function SecurityPage() {
  const session = await getSession();
  if (!session) redirect(`${accountsHref('/sign-in')}?next=${encodeURIComponent('/security')}`);

  return <SessionList />;
}
