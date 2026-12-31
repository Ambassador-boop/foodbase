/**
 * The location someone picked last time.
 *
 * Kept in localStorage so the next visit starts where they left off. Both
 * functions swallow every error: a browser in private mode, a blocked storage
 * quota or a value written by an older version of the site must never break the
 * page. Nothing here is a cookie, so nothing is sent anywhere.
 */

export type SavedLocation = {
  lat: number
  lng: number
  /** The address or place name that produced the point, when there was one. */
  label?: string
}

const KEY = 'foodbase.lastLocation'

export function readSavedLocation(): SavedLocation | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedLocation>
    const lat = Number(parsed.lat)
    const lng = Number(parsed.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
    const label = typeof parsed.label === 'string' ? parsed.label : undefined
    return { lat, lng, label }
  } catch {
    return null
  }
}

export function saveLocation(location: SavedLocation): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(location))
  } catch {
    // Storage is a convenience here, not a requirement.
  }
}

/** The address bar for a search, with or without a point. */
export function nearMeHref(input: { lat?: number | null; lng?: number | null; q?: string | null }): string {
  const params = new URLSearchParams()
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    params.set('lat', input.lat.toFixed(6))
    params.set('lng', input.lng.toFixed(6))
  }
  const q = (input.q ?? '').trim()
  if (q) params.set('q', q)
  const query = params.toString()
  return query ? `/restaurants/near-me?${query}` : '/restaurants/near-me'
}
