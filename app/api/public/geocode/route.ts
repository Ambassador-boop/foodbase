import { NextRequest, NextResponse } from 'next/server'
import { searchNigeriaAddress } from '@/lib/mapbox/server'
import { RATE_LIMITS, enforceRateLimit } from '@/lib/rate-limit'

/**
 * GET /api/public/geocode?q=lekki
 *
 * Address suggestions for the search field on /restaurants/near-me, from the
 * Mapbox geocoder, restricted to Nigeria here and not in the browser.
 *
 * It answers `{ results: [] }` for everything it cannot do: no token, a query
 * that is too short, a Mapbox timeout. The search field then simply shows no
 * suggestions and still submits what was typed, so a customer is never stuck
 * because a third party is down.
 */
export const revalidate = 0

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, RATE_LIMITS.publicSearchIp)
  if (limited) return limited

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim()
  if (query.length < 3) {
    return NextResponse.json({ results: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const results = await searchNigeriaAddress(query, { limit: 6 })

  return NextResponse.json(
    {
      results: results.map((result) => ({
        id: result.id,
        name: result.name,
        placeName: result.placeName,
        lat: result.lat,
        lng: result.lng,
      })),
    },
    {
      // A geocoder answer for the same words is stable enough to keep for a
      // minute, and this keeps the Mapbox bill down.
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' },
    },
  )
}
