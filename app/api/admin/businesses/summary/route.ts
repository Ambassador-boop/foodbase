import { NextRequest, NextResponse } from 'next/server'
import { requirePermission } from '@/lib/session'
import { resolveAdminPeriod, serialisePeriod } from '@/lib/admin-period'
import { getBusinessPerformance } from '@/lib/admin-analytics'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission('businesses.view')
    if (!auth.ok) return auth.response

    const params = request.nextUrl.searchParams
    const period = resolveAdminPeriod({ range: params.get('range'), from: params.get('from'), to: params.get('to') })
    const businesses = await getBusinessPerformance(period)

    return NextResponse.json({ period: serialisePeriod(period), businesses })
  } catch (error) {
    console.error('[admin] business performance failed', error)
    return NextResponse.json({ error: 'Failed to fetch business performance' }, { status: 500 })
  }
}
