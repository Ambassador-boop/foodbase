import { Container } from '@/components/site/section'
import { RestaurantListSkeleton } from '@/components/site/skeletons'

/**
 * The results are a database read, so there is a moment before they arrive.
 * This is the same page shape with grey blocks in place of the words, which
 * keeps the scroll position and the layout still.
 */
export default function NearMeLoading() {
  return (
    <Container className="py-8 md:py-12">
      <div className="h-9 w-64 rounded-[4px] bg-brand-100" aria-hidden="true" />
      <div className="mt-3 h-4 w-full max-w-lg rounded-[4px] bg-brand-100" aria-hidden="true" />
      <div className="mt-6 h-13 w-full rounded-[8px] bg-brand-100" aria-hidden="true" />
      <p className="sr-only">Loading restaurants</p>
      <RestaurantListSkeleton />
    </Container>
  )
}
