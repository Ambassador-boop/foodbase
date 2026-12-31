import type { MetadataRoute } from 'next'
import { getAll } from '@/lib/db'
import { site } from '@/lib/site/content'

/**
 * The sitemap for foodbase.ng.
 *
 * Every public page, plus every restaurant that is switched on. The slugs come
 * from the database at build and then at most once an hour, so a new restaurant
 * appears without a deploy and a closed one drops out.
 *
 * A database that cannot be reached is not a reason to serve no sitemap: the
 * static pages are still correct, and they are returned on their own.
 */

export const revalidate = 3600

const STATIC_PATHS = [
  '/',
  '/restaurants/near-me',
  '/for-restaurants',
  '/pricing',
  '/about',
  '/security',
  '/terms',
  '/privacy',
  '/refund-policy',
  '/cancellation-policy',
]

function rowsOf<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[]
  const rows = (raw as { rows?: unknown } | null | undefined)?.rows
  return Array.isArray(rows) ? (rows as T[]) : []
}

async function restaurantEntries(): Promise<MetadataRoute.Sitemap> {
  try {
    const rows = await getAll(
      `SELECT slug, updated_at FROM businesses
        WHERE is_active = true AND slug IS NOT NULL
        ORDER BY name ASC
        LIMIT 5000`,
      [],
    )
    return rowsOf<{ slug: string; updated_at: string | null }>(rows)
      .filter((row) => typeof row.slug === 'string' && row.slug.length > 0)
      .map((row) => ({
        url: `${site.origin}/${row.slug}`,
        lastModified: row.updated_at ? new Date(row.updated_at) : new Date(),
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      }))
  } catch {
    return []
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const pages: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
    url: path === '/' ? site.origin : `${site.origin}${path}`,
    lastModified: now,
    changeFrequency: path === '/restaurants/near-me' ? ('daily' as const) : ('monthly' as const),
    priority: path === '/' ? 1 : 0.8,
  }))

  return [...pages, ...(await restaurantEntries())]
}
