import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/dashboard-shell'
import { EditorialFontScope } from '@/lib/editorial-fonts'
import { getSession } from '@/lib/session'
import { accountsUrl, dashHref } from '@/lib/links'
import { AccessDenied } from '@/components/auth/access-denied'

export const dynamic = 'force-dynamic'

/**
 * The dashboard's server guard.
 *
 * The shell below it is a client component (it owns the sidebar, the business
 * switcher and the Median bridge), so the session check cannot live inside it.
 * It lives here instead, on the Node runtime, against the database: no session
 * means the sign-in form, and the wrong role means a 403 with the links that
 * role can use, never a redirect back into the same guard.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) {
    const requestHeaders = await headers()
    const path = requestHeaders.get('x-fb-pathname') ?? dashHref('/')
    redirect(`${accountsUrl('/sign-in')}?next=${encodeURIComponent(path)}`)
  }
  if (session.activeRole !== 'business_owner') {
    return <AccessDenied activeRole={session.activeRole} where="the restaurant dashboard" />
  }

  return (
    <EditorialFontScope>
      <DashboardShell>{children}</DashboardShell>
    </EditorialFontScope>
  )
}
