'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Crosshair, MagnifyingGlass } from '@phosphor-icons/react/dist/ssr'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { nearMeHref, saveLocation } from '@/lib/site/last-location'

/**
 * The search field on /restaurants/near-me.
 *
 * An accessible combobox: type an address or a restaurant name, and address
 * suggestions arrive 250 ms after you stop typing. Arrow keys move through them,
 * Enter takes the highlighted one, Escape closes the list and leaves what you
 * typed alone. The full keyboard pattern is here because a list of suggestions
 * that only works with a mouse is a list half the people cannot use.
 *
 * Picking a suggestion keeps the point in the address bar, so the result can be
 * shared and reloaded. "Use my location" asks the browser, and says plainly what
 * happened when it is refused.
 */

type Suggestion = {
  id: string
  name: string
  placeName: string
  lat: number
  lng: number
}

export function NearMeSearch({
  initialQuery,
  hasPoint,
  pointLabel,
}: {
  initialQuery: string
  hasPoint: boolean
  pointLabel: string | null
}) {
  const router = useRouter()
  const listId = useId()
  const [value, setValue] = useState(initialQuery)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [loading, setLoading] = useState(false)
  const abort = useRef<AbortController | null>(null)

  // 250 ms after the last keystroke, ask the server for addresses.
  useEffect(() => {
    const query = value.trim()
    if (query.length < 3) {
      setSuggestions([])
      setOpen(false)
      return
    }
    const timer = setTimeout(async () => {
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      setLoading(true)
      try {
        const response = await fetch(`/api/public/geocode?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('geocode failed')
        const data = (await response.json()) as { results?: Suggestion[] }
        setSuggestions(Array.isArray(data.results) ? data.results : [])
        setOpen(true)
        setActive(-1)
      } catch {
        // Aborted, offline or refused: no suggestions, and the typed text still
        // submits. Nothing to shout about.
      } finally {
        setLoading(false)
      }
    }, 250)

    return () => clearTimeout(timer)
  }, [value])

  const choose = (suggestion: Suggestion) => {
    setOpen(false)
    setSuggestions([])
    setValue(suggestion.name)
    saveLocation({ lat: suggestion.lat, lng: suggestion.lng, label: suggestion.name })
    router.push(nearMeHref({ lat: suggestion.lat, lng: suggestion.lng, q: suggestion.name }))
  }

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
        saveLocation(next)
        setLocating(false)
        router.push(nearMeHref({ lat: next.lat, lng: next.lng, q: '' }))
      },
      (error) => {
        setLocating(false)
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
    if (active >= 0 && suggestions[active]) {
      choose(suggestions[active])
      return
    }
    setOpen(false)
    router.push(nearMeHref({ q: value }))
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) setOpen(suggestions.length > 0)
      setActive((current) => (suggestions.length === 0 ? -1 : (current + 1) % suggestions.length))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (suggestions.length === 0) return
      setActive((current) => (current <= 0 ? suggestions.length - 1 : current - 1))
      return
    }
    if (event.key === 'Escape') {
      setOpen(false)
      setActive(-1)
      return
    }
    if (event.key === 'Enter' && open && active >= 0 && suggestions[active]) {
      event.preventDefault()
      choose(suggestions[active])
    }
  }

  const activeId = active >= 0 ? `${listId}-option-${active}` : undefined

  return (
    <form onSubmit={submit} role="search" aria-label="Search restaurants by name or address">
      <div
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <label htmlFor="near-me-search" className="sr-only">
              Restaurant name or address
            </label>
            <MagnifyingGlass
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <Input
              id="near-me-search"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={onKeyDown}
              onFocus={() => setOpen(suggestions.length > 0)}
              placeholder="Restaurant name or address"
              autoComplete="off"
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeId}
              className="h-13 pl-10 bg-surface text-base"
            />
            {open && suggestions.length > 0 ? (
              <ul
                id={listId}
                role="listbox"
                aria-label="Address suggestions"
                className="absolute z-30 mt-1 w-full overflow-hidden rounded-[8px] border border-line bg-surface py-1 raised"
              >
                {suggestions.map((suggestion, index) => (
                  <li
                    key={suggestion.id}
                    id={`${listId}-option-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      choose(suggestion)
                    }}
                    className={`cursor-pointer px-3 py-2 type-small ${
                      index === active ? 'bg-brand-50 text-brand-800' : 'text-ink'
                    }`}
                  >
                    <span className="block font-medium">{suggestion.name}</span>
                    <span className="block text-ink-muted">{suggestion.placeName}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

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
          <Button type="submit" size="lg" className="shrink-0">
            Search
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <p aria-live="polite" className="type-small text-ink-muted">
          {message ??
            (hasPoint
              ? `Showing restaurants near ${pointLabel ?? 'your location'}.`
              : loading
                ? 'Looking for addresses'
                : '')}
        </p>
        {hasPoint ? (
          <Link
            href="/restaurants/near-me"
            scroll={false}
            className="type-small text-brand-700 underline underline-offset-4"
          >
            Clear location
          </Link>
        ) : null}
      </div>
    </form>
  )
}
