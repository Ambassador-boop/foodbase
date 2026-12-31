import { getAll } from '@/lib/db'
import { normaliseAreaRow } from '@/lib/delivery/storage'
import { matchArea } from '@/lib/delivery/matching'
import { haversineMeters, isValidLatLng } from '@/lib/delivery/geo'
import type { DeliveryArea, LatLng } from '@/lib/delivery/types'
import {
  DAY_LABELS,
  formatTime12h,
  hasConfiguredHours,
  isOpenAt,
  lagosNow,
  nextOpeningAt,
  type DayHours,
} from '@/lib/hours-shared'
import { walkingMinutesBatch, walkingLabel } from './walking'

/**
 * The restaurant list behind /restaurants/near-me.
 *
 * Four questions per restaurant, and each one is answered by the module that
 * already owns it: is it open (lib/hours-shared), how far is it
 * (lib/delivery/geo), does it deliver here and for how much
 * (lib/delivery/matching), and how long is the walk (lib/site/walking).
 *
 * A database that is missing a table, or missing a column an earlier batch
 * added, must never break the page: every loader catches its own errors and the
 * page renders an honest empty state instead of a stack trace.
 */

export type PublicRestaurant = {
  id: string
  name: string
  slug: string
  /** City or area, whichever the restaurant has. */
  place: string | null
  coverImageUrl: string | null
  logoUrl: string | null
  lat: number | null
  lng: number | null
  /** Minutes the kitchen needs, when the owner has set one. */
  prepTimeMinutes: number | null
}

export type RestaurantResult = PublicRestaurant & {
  distanceMeters: number | null
  distanceLabel: string | null
  walkingLabel: string | null
  /** null when the owner has not set opening hours. */
  openNow: boolean | null
  /** "Closes 9:00 PM", "Opens tomorrow at 10:00 AM", or null. */
  hoursLabel: string | null
  prepTimeMinutes: number | null
  /** null when no location was chosen. */
  delivers: boolean | null
  deliveryFee: number | null
}

type BusinessRow = Record<string, unknown>

function rowsOf<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[]
  const rows = (raw as { rows?: unknown } | null | undefined)?.rows
  return Array.isArray(rows) ? (rows as T[]) : []
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** Columns this page would like, kept apart so a missing one is not fatal. */
async function businessColumns(): Promise<Set<string>> {
  try {
    const rows = await getAll(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'businesses'`,
      [],
    )
    return new Set(rowsOf<{ column_name: string }>(rows).map((row) => String(row.column_name)))
  } catch {
    return new Set()
  }
}

/**
 * Every active restaurant, alphabetically.
 *
 * `is_active` is the only filter: an inactive restaurant is one the platform has
 * switched off, and it should not appear in a public list at all.
 */
export async function loadActiveRestaurants(): Promise<PublicRestaurant[]> {
  try {
    const columns = await businessColumns()
    if (columns.size === 0) return []

    const optional: string[] = []
    if (columns.has('cover_image_url')) optional.push('cover_image_url')
    if (columns.has('logo_url')) optional.push('logo_url')
    if (columns.has('latitude') && columns.has('longitude')) optional.push('latitude', 'longitude')
    if (columns.has('prep_time_minutes')) optional.push('prep_time_minutes')

    const rows = await getAll(
      `SELECT id, name, slug, city, state${optional.length ? `, ${optional.join(', ')}` : ''}
         FROM businesses
        WHERE is_active = true
        ORDER BY name ASC
        LIMIT 200`,
      [],
    )

    return rowsOf<BusinessRow>(rows)
      .map((row) => {
        const city = typeof row.city === 'string' ? row.city.trim() : ''
        const state = typeof row.state === 'string' ? row.state.trim() : ''
        const lat = num(row.latitude)
        const lng = num(row.longitude)
        return {
          id: String(row.id),
          name: String(row.name ?? ''),
          slug: String(row.slug ?? ''),
          place: city || state || null,
          coverImageUrl: typeof row.cover_image_url === 'string' ? row.cover_image_url : null,
          logoUrl: typeof row.logo_url === 'string' ? row.logo_url : null,
          lat: lat !== null && Math.abs(lat) <= 90 ? lat : null,
          lng: lng !== null && Math.abs(lng) <= 180 ? lng : null,
          prepTimeMinutes: num(row.prep_time_minutes),
        }
      })
      .filter((restaurant) => restaurant.slug.length > 0)
  } catch (error) {
    console.warn('[near-me] could not load restaurants', error)
    return []
  }
}

/** One query for every business's week, rather than one query each. */
async function loadHours(ids: string[]): Promise<Map<string, DayHours[]>> {
  const map = new Map<string, DayHours[]>()
  if (ids.length === 0) return map
  try {
    const rows = await getAll(
      `SELECT business_id, day_of_week, is_closed, open_time, close_time
         FROM business_hours
        WHERE business_id = ANY($1::text[])`,
      [ids],
    )
    for (const row of rowsOf<Record<string, unknown>>(rows)) {
      const businessId = String(row.business_id)
      const list = map.get(businessId) ?? []
      list.push({
        day_of_week: Number(row.day_of_week),
        is_closed: Boolean(row.is_closed),
        open_time: row.open_time ? String(row.open_time).slice(0, 5) : null,
        close_time: row.close_time ? String(row.close_time).slice(0, 5) : null,
      })
      map.set(businessId, list)
    }
  } catch {
    // No business_hours table: every restaurant reads as "hours not set".
  }
  return map
}

/** One query for every business's delivery areas. */
async function loadAreas(ids: string[]): Promise<Map<string, DeliveryArea[]>> {
  const map = new Map<string, DeliveryArea[]>()
  if (ids.length === 0) return map
  try {
    const rows = await getAll(
      `SELECT * FROM delivery_areas WHERE business_id = ANY($1::text[]) AND is_active = true`,
      [ids],
    )
    for (const row of rowsOf<Record<string, unknown>>(rows)) {
      const area = normaliseAreaRow(row)
      const list = map.get(area.business_id) ?? []
      list.push(area)
      map.set(area.business_id, list)
    }
  } catch {
    // No delivery_areas table: no restaurant claims to deliver.
  }
  return map
}

/** "Closes 9:00 PM" while open, otherwise the next opening. */
function hoursLabelFor(days: DayHours[], now: Date): { openNow: boolean | null; label: string | null } {
  if (!hasConfiguredHours(days)) return { openNow: null, label: null }

  const openNow = isOpenAt(days, now)
  if (!openNow) {
    const next = nextOpeningAt(days, now)
    return { openNow, label: next ? next.label : null }
  }

  // Open now: say when it closes. A window that runs past midnight closes on the
  // following day, so read the row that is actually covering this minute.
  const today = days.find((day) => day.day_of_week === now.getDay())
  const yesterday = days.find((day) => day.day_of_week === (now.getDay() + 6) % 7)
  const todayCloseTime = today?.close_time ?? null
  const minutes = now.getHours() * 60 + now.getMinutes()
  const toMinutes = (value: string | null) => {
    if (!value) return null
    const [hour, minute] = value.split(':')
    const hours = Number(hour)
    return Number.isFinite(hours) ? hours * 60 + Number(minute ?? 0) : null
  }

  const todayOpen = today && !today.is_closed ? toMinutes(today.open_time) : null
  const todayClose = today && !today.is_closed ? toMinutes(today.close_time) : null
  if (todayOpen !== null && todayClose !== null) {
    if (todayClose > todayOpen && minutes >= todayOpen && minutes < todayClose) {
      return { openNow, label: `Closes ${formatTime12h(todayCloseTime)}` }
    }
    if (todayClose <= todayOpen && minutes >= todayOpen) {
      return { openNow, label: `Closes ${formatTime12h(todayCloseTime)}` }
    }
  }
  if (yesterday && !yesterday.is_closed) {
    const yClose = toMinutes(yesterday.close_time)
    if (yClose !== null && minutes < yClose) {
      return { openNow, label: `Closes ${formatTime12h(yesterday.close_time)}` }
    }
  }
  return { openNow, label: `Open today until ${formatTime12h(todayCloseTime) || DAY_LABELS[now.getDay()]}` }
}

function formatDistance(meters: number): string {
  if (meters < 950) return `${Math.max(50, Math.round(meters / 50) * 50)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

/**
 * The list the page renders.
 *
 * `origin` is the point the customer chose, or null for the default state, in
 * which case nothing claims a distance and the list is alphabetical.
 */
export async function loadNearbyRestaurants(origin: LatLng | null): Promise<RestaurantResult[]> {
  const restaurants = await loadActiveRestaurants()
  const ids = restaurants.map((restaurant) => restaurant.id)

  const [hours, areas] = await Promise.all([loadHours(ids), loadAreas(ids)])
  const now = lagosNow()

  // Walking times only matter when there is somewhere to walk from.
  const points = restaurants.map((restaurant) =>
    restaurant.lat !== null && restaurant.lng !== null ? { lat: restaurant.lat, lng: restaurant.lng } : null,
  )
  const measured =
    isValidLatLng(origin) && points.some(Boolean)
      ? await walkingMinutesBatch(origin, points)
      : points.map(() => null)

  return restaurants.map((restaurant, index) => {
    const point = points[index]
    const days = hours.get(restaurant.id) ?? []
    const { openNow, label } = hoursLabelFor(days, now)
    const distance = isValidLatLng(origin) && isValidLatLng(point) ? haversineMeters(origin, point) : null

    let delivers: boolean | null = null
    let deliveryFee: number | null = null
    if (isValidLatLng(origin)) {
      const area = matchArea(areas.get(restaurant.id) ?? [], origin)
      delivers = area !== null
      deliveryFee = area ? Math.max(0, Number(area.fee) || 0) : null
    }

    return {
      ...restaurant,
      distanceMeters: distance,
      distanceLabel: distance !== null ? formatDistance(distance) : null,
      walkingLabel: isValidLatLng(origin) ? walkingLabel(point, origin, measured[index] ?? null) : null,
      openNow,
      hoursLabel: label,
      delivers,
      deliveryFee,
    }
  })
}

/** Sorting and filtering, in one place so the page and any test agree. */
export function sortResults(
  results: RestaurantResult[],
  sort: 'nearest' | 'name',
): RestaurantResult[] {
  const copy = [...results]
  if (sort === 'name') {
    copy.sort((a, b) => a.name.localeCompare(b.name))
    return copy
  }
  copy.sort((a, b) => {
    // Restaurants with no coordinates cannot be nearest to anything; they go
    // after the ones that can be placed, in name order.
    if (a.distanceMeters === null && b.distanceMeters === null) return a.name.localeCompare(b.name)
    if (a.distanceMeters === null) return 1
    if (b.distanceMeters === null) return -1
    if (a.distanceMeters !== b.distanceMeters) return a.distanceMeters - b.distanceMeters
    return a.name.localeCompare(b.name)
  })
  return copy
}

/** Free-text search over a name and the place it sits in. */
export function matchesQuery(result: RestaurantResult, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  const haystack = `${result.name} ${result.place ?? ''} ${result.slug.replace(/-/g, ' ')}`.toLowerCase()
  return needle
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word))
}
