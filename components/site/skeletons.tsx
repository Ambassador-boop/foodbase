/**
 * Loading states.
 *
 * Grey blocks in the shape of the thing that is coming, so the page does not
 * jump when the data lands. No spinner, no shimmer, no logo bouncing: the
 * skeleton is the layout.
 */

export function TextLine({ width = '100%' }: { width?: string }) {
  return <div className="h-4 rounded-[4px] bg-brand-100" style={{ width }} />
}

export function RestaurantListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="mt-4">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex flex-col gap-4 border-b border-line py-6 sm:flex-row sm:gap-6">
          <div className="aspect-[4/3] w-full shrink-0 rounded-[14px] bg-brand-100 sm:w-[200px]" />
          <div className="flex-1 space-y-3 py-1">
            <div className="h-5 w-2/5 rounded-[4px] bg-brand-100" />
            <div className="h-4 w-1/3 rounded-[4px] bg-brand-100" />
            <div className="h-4 w-1/2 rounded-[4px] bg-brand-100" />
          </div>
          <div className="h-11 w-28 rounded-[8px] bg-brand-100 sm:self-center" />
        </div>
      ))}
    </div>
  )
}

export function PricingSkeleton() {
  return (
    <div aria-hidden="true" className="mt-10 grid gap-12 md:grid-cols-2 md:gap-16">
      {[0, 1].map((column) => (
        <div key={column} className="space-y-3">
          <div className="h-8 w-1/2 rounded-[4px] bg-brand-100" />
          <TextLine />
          <TextLine width="90%" />
          <TextLine width="70%" />
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-8 w-full rounded-[4px] bg-brand-100" />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
