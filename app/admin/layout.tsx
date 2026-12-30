import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AdminShell } from '@/components/admin/shell'
import { EditorialFontScope } from '@/lib/editorial-fonts'
import { getSession, sessionCan } from '@/lib/session'
import { accountsUrl, adminHref } from '@/lib/links'
import { permissionForAdminPage } from '@/lib/route-permissions'
import { AccessDenied } from '@/components/auth/access-denied'
import { NoPermission } from '@/components/auth/no-permission'
import { ADMIN_ROLE_LABELS } from '@/lib/permissions'

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
}

export const dynamic = 'force-dynamic'

/**
 * The admin console's server guard.
 *
 * Every page under app/admin is a client component that fetches its data from
 * /api/admin, and every one of those routes checks its own permission. This
 * layout is the other half: it refuses the page itself, so a support admin who
 * types /users sees a sentence rather than a screen full of failed requests.
 *
 * Which permission a page needs comes from lib/route-permissions.ts, keyed on the
 * internal path the proxy passes down in `x-fb-pathname`.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) {
    const requestHeaders = await headers()
    const path = requestHeaders.get('x-fb-pathname') ?? adminHref('/')
    redirect(`${accountsUrl('/sign-in')}?next=${encodeURIComponent(path)}`)
  }
  if (session.activeRole !== 'admin') return <AccessDenied activeRole={session.activeRole} where="the admin console" />

  const requestHeaders = await headers()
  const internalPath = requestHeaders.get('x-fb-pathname') ?? adminHref('/')
  const required = permissionForAdminPage(internalPath)

  if (!sessionCan(session, required)) {
    return (
      <NoPermission
        adminRole={session.adminRole ? ADMIN_ROLE_LABELS[session.adminRole] : 'Unassigned'}
        permission={required}
      />
    )
  }

  // The console uses the dashboard design system, so it loads the editorial
  // pairing here rather than in the root layout.
  return (
    <EditorialFontScope>
      <AdminShell permissions={[...session.permissions]}>{children}</AdminShell>
    </EditorialFontScope>
  )
}
