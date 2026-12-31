import { haversineMeters, isValidLatLng } from '@/lib/delivery/geo'
import { mapboxToken } from '@/lib/mapbox/server'
import type { LatLng } from '@/lib/delivery/types'

/**
 * Walking time to a restaurant.
 *
 * Mapbox's walking matrix answers this properly, one request for a batch of
 * restaurants, cached for ten minutes per origin and destination pair. When it
 * cannot answer (no token, a timeout, a restaurant with no coordinates) we fall
 * back to a straight line at 5 km/h, and the caller labels that with a tilde so
 * nobody reads it as a measurement.
 *
 * Nothing here throws: a walking time is a nice extra on a card, and a card must
 * still render without one.
 */

/** The fallback speed the label promises. */
export const WALK_KMH = 5

/** Mapbox allows 25 coordinates in a matrix request, so 24 destinations plus the origin. */
const MAX_DESTINATIONS_PER_REQUEST = 24

/** Ten minutes, as the brief asks, in milliseconds. */
const PAIR_TTL_MS = 10 * 60 * 1000

type Pair = { minutes: number; at: number }
const pairCache = new Map<string, Pair>()

const key = (origin: LatLng, destination: LatLng) =>
  `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}>${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`

function readPair(origin: LatLng, destination: LatLng): number | null {
  const hit = pairCache.get(key(origin, destination))
  if (!hit) return null
  if (Date.now() - hit.at > PAIR_TTL_MS) {
    pairCache.delete(key(origin, destination))
    return null
  }
  return hit.minutes
}

function writePair(origin: LatLng, destination: LatLng, minutes: number) {
  if (pairCache.size > 2000) pairCache.clear()
  pairCache.set(key(origin, destination), { minutes, at: Date.now() })
}

/** Straight line at 5 km/h, rounded up to whole minutes. Never zero. */
export function approximateWalkingMinutes(meters: number): number {
  const minutes = (meters / 1000 / WALK_KMH) * 60
  return Math.max(1, Math.round(minutes))
}

async function matrixChunk(origin: LatLng, destinations: LatLng[]): Promise<(number | null)[]> {
  const token = mapboxToken()
  if (!token) return destinations.map(() => null)

  const coordinates = [origin, ...destinations].map((point) => `${point.lng},${point.lat}`).join(';')
  const url =
    `https://api.mapbox.com/directions-matrix/v1/mapbox/walking/${coordinates}` +
    `?sources=0&annotations=duration`

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6000)
    const response = await fetch(`${url}&access_token=${encodeURIComponent(token)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      // Ten minutes per batch, on top of the in-process pair cache.
      next: { revalidate: 600 },
    })
    clearTimeout(timer)
    if (!response.ok) return destinations.map(() => null)
    const data = (await response.json()) as { durations?: Array<Array<number | null>> }
    const row = data?.durations?.[0]
    if (!Array.isArray(row)) return destinations.map(() => null)
    // Index 0 is the origin itself; the destinations follow in order.
    return destinations.map((_, index) => {
      const seconds = Number(row[index + 1])
      if (!Number.isFinite(seconds) || seconds <= 0) return null
      return Math.max(1, Math.round(seconds / 60))
    })
  } catch {
    return destinations.map(() => null)
  }
}

/**
 * Walking minutes from one origin to each destination, keyed by the destination's
 * position in the input array. A null means "Mapbox could not say", and the
 * caller falls back to the approximate figure.
 */
export async function walkingMinutesBatch(
  origin: LatLng,
  destinations: Array<LatLng | null>,
): Promise<Array<number | null>> {
  const result: Array<number | null> = destinations.map(() => null)
  if (!isValidLatLng(origin)) return result

  // Everything already known, and the list of what still needs asking.
  const missing: Array<{ index: number; point: LatLng }> = []
  destinations.forEach((point, index) => {
    if (!isValidLatLng(point)) return
    const cached = readPair(origin, point)
    if (cached !== null) result[index] = cached
    else missing.push({ index, point })
  })

  if (missing.length === 0) return result

  for (let start = 0; start < missing.length; start += MAX_DESTINATIONS_PER_REQUEST) {
    const chunk = missing.slice(start, start + MAX_DESTINATIONS_PER_REQUEST)
    const answers = await matrixChunk(origin, chunk.map((entry) => entry.point))
    answers.forEach((minutes, offset) => {
      const entry = chunk[offset]
      if (!entry || minutes === null) return
      result[entry.index] = minutes
      writePair(origin, entry.point, minutes)
    })
  }

  return result
}

/** The label a card shows. A tilde means "estimated from the straight line". */
export function walkingLabel(
  point: LatLng | null,
  origin: LatLng | null,
  measured: number | null,
): string | null {
  if (!isValidLatLng(point)) return null
  if (measured !== null) return `${measured} min walk`
  if (!isValidLatLng(origin)) return null
  return `~${approximateWalkingMinutes(haversineMeters(origin, point))} min walk`
}
