import Link from 'next/link'

/**
 * Filters, sort and the list/map choice.
 *
 * All three are links, not buttons: the state lives in the address bar, so the
 * page can be shared, the back button works, and the whole thing runs without a
 * line of JavaScript. The only interactive part of this page is the map itself.
 */

export type NearMeParams = {
  q: string
  lat: number | null
  lng: number | null
  open: boolean
  delivers: boolean
  sort: 'nearest' | 'name'
  view: 'list' | 'map'
}

function href(params: NearMeParams, patch: Partial<NearMeParams>): string {
  const next = { ...params, ...patch }
  const search = new URLSearchParams()
  if (next.q) search.set('q', next.q)
  if (next.lat !== null && next.lng !== null) {
    search.set('lat', next.lat.toFixed(6))
    search.set('lng', next.lng.toFixed(6))
  }
  if (next.open) search.set('open', '1')
  if (next.delivers) search.set('delivers', '1')
  if (next.sort !== 'nearest') search.set('sort', next.sort)
  if (next.view !== 'list') search.set('view', next.view)
  const query = search.toString()
  return query ? `/restaurants/near-me?${query}` : '/restaurants/near-me'
}

function Chip({
  active,
  children,
  to,
}: {
  active: boolean
  children: React.ReactNode
  to: string
}) {
  return (
    <Link
      href={to}
      aria-current={active ? 'true' : undefined}
      scroll={false}
      className={`inline-flex h-9 items-center rounded-full border px-3 type-small font-medium ${
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-line-strong bg-surface text-ink hover:bg-brand-50'
      }`}
    >
      {children}
    </Link>
  )
}

function Segment({ active, children, to }: { active: boolean; children: React.ReactNode; to: string }) {
  return (
    <Link
      href={to}
      aria-current={active ? 'true' : undefined}
      scroll={false}
      className={`inline-flex h-9 items-center border px-3 type-small font-medium first:rounded-l-[8px] last:rounded-r-[8px] ${
        active
          ? 'border-brand-600 bg-brand-50 text-brand-800'
          : 'border-line-strong bg-surface text-ink hover:bg-brand-50'
      }`}
    >
      {children}
    </Link>
  )
}

export function NearMeControls({ params, hasPoint }: { params: NearMeParams; hasPoint: boolean }) {
  return (
    <div className="flex flex-col gap-4 border-y border-line py-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <Chip active={params.open} to={href(params, { open: !params.open })}>
          Open now
        </Chip>
        {hasPoint ? (
          <Chip active={params.delivers} to={href(params, { delivers: !params.delivers })}>
            Delivers to me
          </Chip>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="type-small font-semibold text-ink-muted">Sort</span>
          <div className="flex">
            {hasPoint ? (
              <Segment active={params.sort === 'nearest'} to={href(params, { sort: 'nearest' })}>
                Nearest
              </Segment>
            ) : null}
            <Segment active={params.sort === 'name'} to={href(params, { sort: 'name' })}>
              Name
            </Segment>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="type-small font-semibold text-ink-muted">View</span>
          <div className="flex">
            <Segment active={params.view === 'list'} to={href(params, { view: 'list' })}>
              List
            </Segment>
            <Segment active={params.view === 'map'} to={href(params, { view: 'map' })}>
              Map
            </Segment>
          </div>
        </div>
      </div>
    </div>
  )
}
