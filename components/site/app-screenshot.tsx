import fs from 'node:fs'
import path from 'node:path'
import Image from 'next/image'

/**
 * A real screenshot of the product, framed.
 *
 * The owner adds the real screenshots at the end of the project. Until the file
 * exists this component renders nothing at all, so the section around it reads
 * correctly with no gap, no placeholder box and no stock image of somebody
 * else's dashboard. A generated picture of a product that does not look like
 * that is worse than no picture.
 *
 * Files live at /public/screenshots/<name>.webp, 2x the width they are shown at.
 */
export function AppScreenshot({
  name,
  alt,
  width = 1200,
  height = 900,
  className,
}: {
  name: string
  alt: string
  width?: number
  height?: number
  className?: string
}) {
  const file = path.join(process.cwd(), 'public', 'screenshots', `${name}.webp`)
  if (!fs.existsSync(file)) return null

  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-[14px] border border-line bg-surface raised">
        <Image
          src={`/screenshots/${name}.webp`}
          alt={alt}
          width={width}
          height={height}
          sizes="(min-width: 1024px) 560px, (min-width: 768px) 50vw, 100vw"
          className="h-auto w-full"
        />
      </div>
    </figure>
  )
}
