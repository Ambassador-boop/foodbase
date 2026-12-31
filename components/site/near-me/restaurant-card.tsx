import Image from 'next/image'
import Link from 'next/link'
import { Logo } from '@/components/brand/logo'
import { formatNaira } from '@/lib/format'
import type { RestaurantResult } from '@/lib/site/restaurants'

/**
 * One restaurant in the list.
 *
 * The cover is the restaurant's own photograph. When there is none, the card
 * shows a flat brand-100 block with the logo mark: never a stock photo of food
 * that restaurant does not sell.
 *
 * A rating is not shown, because there is no rating data in the product. An
 * empty star row would be worse than nothing.
 */
export function RestaurantCard({ restaurant }: { restaurant: RestaurantResult }) {
  const openLabel =
    restaurant.openNow === null ? null : restaurant.openNow ? 'Open now' : 'Closed now'

  return (
    <article className="flex flex-col gap-4 border-b border-line py-6 sm:flex-row sm:gap-6">
      <div className="relative w-full shrink-0 overflow-hidden rounded-[14px] bg-brand-100 sm:w-[200px]">
        {restaurant.coverImageUrl ? (
          <Image
            src={restaurant.coverImageUrl}
            alt={`${restaurant.name} cover`}
            width={400}
            height={300}
            sizes="(min-width: 640px) 200px, 100vw"
            className="aspect-[4/3] w-full object-cover"
          />
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center bg-brand-100">
            <Logo variant="mark" size={44} tone="brown" decorative />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="type-h3 text-ink">
          <Link href={`/${restaurant.slug}`} className="underline-offset-4 hover:underline">
            {restaurant.name}
          </Link>
        </h3>

        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 type-small text-ink-muted">
          {restaurant.place ? <span>{restaurant.place}</span> : null}
          {restaurant.place && openLabel ? <span aria-hidden="true">·</span> : null}
          {openLabel ? (
            <span className={restaurant.openNow ? 'font-medium text-success' : 'font-medium text-ink'}>
              {openLabel}
              {restaurant.hoursLabel ? `, ${restaurant.hoursLabel.toLowerCase()}` : ''}
            </span>
          ) : null}
        </p>

        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 type-small text-ink-muted sm:grid-cols-3">
          {restaurant.distanceLabel ? (
            <div>
              <dt className="sr-only">Distance</dt>
              <dd>{restaurant.distanceLabel} away</dd>
            </div>
          ) : null}
          {restaurant.walkingLabel ? (
            <div>
              <dt className="sr-only">Walking time</dt>
              <dd>{restaurant.walkingLabel}</dd>
            </div>
          ) : null}
          {restaurant.prepTimeMinutes ? (
            <div>
              <dt className="sr-only">Preparation time</dt>
              <dd>About {restaurant.prepTimeMinutes} min to prepare</dd>
            </div>
          ) : null}
          {restaurant.delivers === true ? (
            <div>
              <dt className="sr-only">Delivery</dt>
              <dd>
                Delivers here
                {restaurant.deliveryFee !== null
                  ? restaurant.deliveryFee === 0
                    ? ', free'
                    : `, ${formatNaira(restaurant.deliveryFee, { decimals: 0 })}`
                  : ''}
              </dd>
            </div>
          ) : null}
          {restaurant.delivers === false ? (
            <div>
              <dt className="sr-only">Delivery</dt>
              <dd>Does not deliver here</dd>
            </div>
          ) : null}
        </dl>
      </div>

      <div className="sm:self-center">
        <Link
          href={`/${restaurant.slug}`}
          className="inline-flex h-11 items-center justify-center rounded-[8px] bg-primary px-5 type-small font-medium text-primary-foreground hover:bg-brand-700"
        >
          Order now
        </Link>
      </div>
    </article>
  )
}
