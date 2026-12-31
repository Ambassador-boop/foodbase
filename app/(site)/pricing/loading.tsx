import { Container } from '@/components/site/section'
import { PricingSkeleton } from '@/components/site/skeletons'

/**
 * The fee table is read from the database, so the page has one moment of
 * nothing. This holds the shape of the two columns so the text does not jump.
 */
export default function PricingLoading() {
  return (
    <Container className="py-8 md:py-12">
      <div className="h-9 w-56 rounded-[4px] bg-brand-100" aria-hidden="true" />
      <p className="sr-only">Loading prices</p>
      <PricingSkeleton />
    </Container>
  )
}
