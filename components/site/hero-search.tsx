'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Crosshair } from '@phosphor-icons/react/dist/ssr'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { nearMeHref, readSavedLocation, saveLocation } from '@/lib/site/last-location'

/**
 * The homepage search.
 *
 * Two ways to say where you are: type an address, or let the browser answer.
 * Either way the answer goes in the address bar, so the results page can be
 * shared and reloaded. Nothing is sent anywhere until the form is submitted.
 *
 * This is the only interactive part of the homepage above the questions.
 */
export function HeroSearch() {
  const router = useRouter()
  const [address, setAddress] = useState('')
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  // A location remembered from last time is offered, not assumed: the field
  // stays empty so typing an address is never fighting a filled box.
  useEffect(() => {
    const saved = readSavedLocation()
    if (saved?.label) setMessage(`Last time you searched near ${saved.label}.`)
  }, [])

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setMessage('This browser cannot share a location. Type an address instead.')
      return
    }
    setLocating(true)
    setMessage(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = { lat: position.coords.latitude, lng: position.coords.longitude }
        setPoint(next)
        saveLocation(next)
        setMessage('Using your current location.')
        setLocating(false)
      },
      (error) => {
        setLocating(false)
        setPoint(null)
        setMessage(
          error.code === error.PERMISSION_DENIED
            ? 'You have not allowed location access. Type an address instead.'
            : 'We could not get your location. Type an address instead.',
        )
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    )
  }

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    router.push(nearMeHref({ lat: point?.lat, lng: point?.lng, q: address }))
  }

  return (
    <form onSubmit={submit} className="mt-8 max-w-2xl" role="search" aria-label="Find restaurants near you">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="hero-address" className="sr-only">
          Your address
        </label>
        <Input
          id="hero-address"
          ref={inputRef}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Enter your address"
          autoComplete="street-address"
          className="h-13 bg-surface text-base"
        />
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={useMyLocation}
          aria-busy={locating}
          className="shrink-0"
        >
          <Crosshair size={18} aria-hidden="true" />
          {locating ? 'Finding you' : 'Use my location'}
        </Button>
        <Button type="submit" size="lg" aria-busy={pending} className="shrink-0">
          Find restaurants
        </Button>
      </div>
      <p aria-live="polite" className="mt-3 min-h-5 type-small text-ink-muted">
        {message}
      </p>
    </form>
  )
}
