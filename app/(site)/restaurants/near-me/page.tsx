import type { Metadata } from 'next'
import Link from 'next/link'
import { isValidLatLng } from '@/lib/delivery/geo'
import { loadNearbyRestaurants, matchesQuery, sortResults } from '@/lib/site/restaurants'
import { Container } from '@/components/site/section'
import { NearMeControls, type NearMeParams } from '@/components/site/near-me/near-me-controls'
import { NearMeMap, type MapPoint } from '@/components/site/near-me/near-me-map'
import { NearMeSearch } from '@/components/site/near-me/near-me-search'
import { RestaurantCard } from '@/components/site/near-me/restaurant-card'

export const metadata: Metadata = {
  title: 'Restaurants near you',
  description:
    'Find restaurants on FoodBase near you: see who is open now, how far away they are, the walk and whether they deliver to your address.',
  alternates: { canonical: 'https://foodbase.ng/restaurants/near-me' },
  openGraph: {
    url: 'https://foodbase.ng/restaurants/near-me',
    title: 'Restaurants near you | FoodBase',
    description:
      'See who is open now, how far away they are, the walk and whether they deliver to your address.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Restaurants near you | FoodBase',
    description:
      'See who is open now, how far away they are, the walk and whether they deliver to your address.',
  },
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function text(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function number(value: string | string[] | undefined): number | null {
  const raw = text(value).trim()
  // An empty parameter is not zero: `Number('')` is 0, which would put every
  // visitor at the Gulf of Guinea and quietly filter the list.
  if (raw === '') return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * /restaurants/near-me
 *
 * Public, no sign-in. The first list (no location, no filters) is rendered on
 * the server in name order, so a search engine and a person with JavaScript off
 * both see the restaurants that are actually on the platform.
 *
 * The chosen location lives in the address bar, which is what makes a result
 * shareable and what lets the filters be plain links.
 */
export default async function NearMePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const query = text(params.q).slice(0, 120)
  const lat = number(params.lat)
  const lng = number(params.lng)
  const origin = isValidLatLng({ lat, lng }) ? { lat: lat as number, lng: lng as number } : null
  const hasPoint = origin !== null

  const openOnly = text(params.open) === '1'
  const deliversOnly = text(params.delivers) === '1' && hasPoint
  const sort: NearMeParams['sort'] =
    text(params.sort) === 'name' || !hasPoint ? 'name' : 'nearest'
  const view: NearMeParams['view'] = text(params.view) === 'map' ? 'map' : 'list'

  const controls: NearMeParams = {
    q: query,
    lat: origin?.lat ?? null,
    lng: origin?.lng ?? null,
    open: openOnly,
    delivers: deliversOnly,
    sort,
    view,
  }

  const all = await loadNearbyRestaurants(origin)

  const filtered = all.filter((restaurant) => {
    if (!matchesQuery(restaurant, query)) return false
    if (openOnly && restaurant.openNow !== true) return false
    if (deliversOnly && restaurant.delivers !== true) return false
    return true
  })

  const results = sortResults(filtered, sort)

  const points: MapPoint[] = results
    .filter((restaurant) => restaurant.lat !== null && restaurant.lng !== null)
    .map((restaurant) => ({
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      lat: restaurant.lat as number,
      lng: restaurant.lng as number,
      detail:
        [restaurant.distanceLabel ? `${restaurant.distanceLabel} away` : null, restaurant.openNow === false ? 'Closed now' : null]
          .filter(Boolean)
          .join(' · ') || null,
    }))

  const countLabel =
    results.length === 1 ? '1 restaurant' : `${results.length} restaurants`

  return (
    <Container className="py-8 md:py-12">
      <h1 className="type-h1 text-ink">Restaurants near you</h1>
      <p className="mt-2 max-w-[52ch] type-body text-ink-muted">
        Search by restaurant name or address. We show who is open, how far away they are, and
        whether they deliver to you.
      </p>

      <div className="mt-6">
        <NearMeSearch initialQuery={query} hasPoint={hasPoint} pointLabel={query || null} />
      </div>

      <div className="mt-4">
        <NearMeControls params={controls} hasPoint={hasPoint} />
      </div>

      <p className="mt-4 type-small text-ink-muted" aria-live="polite">
        {countLabel}
        {hasPoint ? ' near you' : ''}
        {openOnly ? ', open now' : ''}
        {deliversOnly ? ', delivering to you' : ''}
      </p>

      {results.length === 0 ? (
        <div className="mt-8 rounded-[14px] border border-line bg-surface p-8 text-center">
          <p className="type-h3 text-ink">No restaurants match this search.</p>
          <p className="mt-2 type-body text-ink-muted">Try another address.</p>
          <Link
            href="/restaurants/near-me"
            className="mt-5 inline-flex h-11 items-center justify-center rounded-[8px] border border-line-strong bg-surface px-5 type-small font-medium text-ink hover:bg-brand-50"
          >
            Start again
          </Link>
        </div>
      ) : view === 'map' ? (
        <div className="mt-4">
          <NearMeMap origin={origin} points={points} />
          <p className="mt-3 type-small text-ink-muted">
            {points.length} of {results.length} shown on the map. Restaurants without a pin are in
            the list.
          </p>
          <ul className="mt-6">
            {results.map((restaurant) => (
              <li key={restaurant.id}>
                <RestaurantCard restaurant={restaurant} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ul className="mt-2">
          {results.map((restaurant) => (
            <li key={restaurant.id}>
              <RestaurantCard restaurant={restaurant} />
            </li>
          ))}
        </ul>
      )}
    </Container>
  )
}
