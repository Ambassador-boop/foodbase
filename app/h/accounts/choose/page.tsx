import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { accountsHref } from '@/lib/links';
import { defaultLandingPath } from '@/lib/hosts';
import { RoleChooser } from '@/components/auth/role-chooser';

export const metadata: Metadata = {
  title: 'Where to?',
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = 'force-dynamic';

/**
 * accounts.foodbase.ng/choose
 *
 * Only shown when the person holds more than one role. Someone with a single
 * role never sees it: sign-in sends them straight to their own host, and landing
 * here with one role redirects rather than asking a question with one answer.
 */
export default async function ChooseRolePage() {
  const session = await getSession();
  if (!session) redirect(accountsHref('/sign-in'));
  if (session.roles.length <= 1) redirect(defaultLandingPath(session.activeRole));

  return <RoleChooser roles={session.roles} />;
}
