'use client'

import { useEffect, useRef, useState } from 'react'
import { hasMapboxToken, loadMapboxGl } from '@/lib/mapbox/client'

/**
 * The map view.
 *
 * Mapbox GL is loaded from Mapbox's CDN by lib/mapbox/client.ts, and only when
 * this component mounts, which only happens when the Map view is chosen. The
 * list page therefore carries no map code at all.
 *
 * Three honest states: the map, "no token configured" and "could not load".
 * Neither of the last two is an error page: the list beside it still works, and
 * the message says so.
 */

export type MapPoint = {
  id: string
  name: string
  slug: string
  lat: number
  lng: number
  detail: string | null
}

const BRAND_600 = '#8C3800'
const BRAND_100 = '#FCECD4'
const BRAND_50 = '#FDF5EA'

/** Nigeria, roughly, for the first view when there is nothing to frame. */
const NIGERIA: [number, number] = [8.6753, 9.082]

export function NearMeMap({
  origin,
  points,
}: {
  origin: { lat: number; lng: number } | null
  points: MapPoint[]
}) {
  const container = useRef<HTMLDivElement | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'no-token' | 'failed'>('loading')

  useEffect(() => {
    let map: any = null
    let cancelled = false

    const start = async () => {
      if (!hasMapboxToken()) {
        setStatus('no-token')
        return
      }
      const mapboxgl = await loadMapboxGl()
      if (cancelled) return
      if (!mapboxgl || !container.current) {
        setStatus('failed')
        return
      }

      const bounds = new mapboxgl.LngLatBounds()
      points.forEach((point) => bounds.extend([point.lng, point.lat]))
      if (origin) bounds.extend([origin.lng, origin.lat])

      map = new mapboxgl.Map({
        container: container.current,
        style: 'mapbox://styles/mapbox/light-v11',
        center: NIGERIA,
        zoom: 5.2,
        attributionControl: true,
      })

      map.on('load', () => {
        setStatus('ready')
        if (points.length > 0 || origin) {
          map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 0 })
        }
      })

      map.on('error', () => {
        // A style or tile failure: keep the page usable.
        if (!cancelled) setStatus('failed')
      })

      // The chosen location first, in cream, so it reads as "you are here".
      if (origin) {
        const you = document.createElement('div')
        you.style.cssText = `width:18px;height:18px;border-radius:9999px;background:${BRAND_100};border:3px solid ${BRAND_600};box-sizing:border-box`
        you.setAttribute('aria-hidden', 'true')
        new mapboxgl.Marker({ element: you })
          .setLngLat([origin.lng, origin.lat])
          .setPopup(
            new mapboxgl.Popup({ offset: 16, closeButton: false }).setHTML(
              `<p style="margin:0;font-size:13px;font-weight:600;color:#1F1611">Your location</p>`,
            ),
          )
          .addTo(map)
      }

      points.forEach((point) => {
        const dot = document.createElement('div')
        dot.style.cssText = `width:16px;height:16px;border-radius:9999px;background:${BRAND_600};border:2px solid ${BRAND_50};box-sizing:border-box;cursor:pointer`
        dot.setAttribute('aria-hidden', 'true')
        const detail = point.detail
          ? `<p style="margin:2px 0 0;font-size:12px;color:#6b5f55">${point.detail}</p>`
          : ''
        new mapboxgl.Marker({ element: dot })
          .setLngLat([point.lng, point.lat])
          .setPopup(
            new mapboxgl.Popup({ offset: 16, closeButton: false }).setHTML(
              `<div style="font-family:inherit"><p style="margin:0;font-size:13px;font-weight:600;color:#1F1611">${point.name}</p>${detail}<a href="/${point.slug}" style="display:inline-block;margin-top:6px;font-size:12px;color:${BRAND_600};text-decoration:underline">Order now</a></div>`,
            ),
          )
          .addTo(map)
      })
    }

    void start()

    return () => {
      cancelled = true
      if (map) map.remove()
    }
  }, [origin, points])

  if (status === 'no-token') {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-[14px] border border-line bg-surface p-6 text-center">
        <p className="max-w-[42ch] type-body text-ink-muted">
          The map needs a Mapbox token, and this deployment does not have one. The list shows the
          same restaurants.
        </p>
      </div>
    )
  }

  if (status === 'failed') {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-[14px] border border-line bg-surface p-6 text-center">
        <p className="max-w-[42ch] type-body text-ink-muted">
          The map could not load. The list shows the same restaurants.
        </p>
      </div>
    )
  }

  return (
    <div
      ref={container}
      role="region"
      aria-label="Map of restaurants near you"
      className="h-[70vh] min-h-[420px] w-full overflow-hidden rounded-[14px] border border-line bg-brand-50"
    />
  )
}
