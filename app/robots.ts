import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { site } from '@/lib/site/content'

/**
 * robots.txt, per host.
 *
 * One deployment answers on five names. Only foodbase.ng is for search engines:
 * the accounts, dashboard, admin and customer hosts are behind a sign-in and
 * have nothing to index. The proxy already labels every request with the host it
 * resolved to (`x-fb-kind`), so this reads that instead of parsing a host name
 * twice.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  let kind = 'public'
  try {
    const requestHeaders = await headers()
    kind = requestHeaders.get('x-fb-kind') ?? 'public'
  } catch {
    kind = 'public'
  }

  if (kind !== 'public') {
    return { rules: [{ userAgent: '*', disallow: '/' }] }
  }

  return {
    rules: [{ userAgent: '*', allow: '/', disallow: '/api/' }],
    sitemap: `${site.origin}/sitemap.xml`,
    host: site.origin,
  }
}
