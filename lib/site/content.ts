/**
 * The public site's facts, in one place.
 *
 * Every value below comes from the owner. A value the owner left blank stays
 * blank here and is then left out of the page completely: no placeholder, no
 * "coming soon", no invented detail. If a page needs a fact that is not in this
 * file, the page does not state it.
 *
 * The brief for this batch left every owner fact blank, so every optional
 * element (support email, phone, address, company name, RC number, social
 * links, the monthly fee sentence, the list of cities) is absent from the site.
 */

export type SocialLink = {
  /** The network's name, as people write it. */
  label: string
  href: string
}

export const site = {
  name: 'FoodBase',
  /** The public host. Used for canonical URLs and the sitemap. */
  origin: 'https://foodbase.ng',
  /** The line under the logo in the footer. */
  tagline: 'Order from restaurants near you. Run your restaurant from one screen.',
} as const

export const ownerFacts: {
  supportEmail: string | null
  phone: string | null
  address: string | null
  companyName: string | null
  rcNumber: string | null
  socials: SocialLink[]
  /** true: restaurants pay a monthly or sign-up fee. false: they do not. null: not given. */
  monthlyFee: boolean | null
  /** Cities the platform operates in today. Empty means the owner did not say. */
  cities: string[]
} = {
  supportEmail: null,
  phone: null,
  address: null,
  companyName: null,
  rcNumber: null,
  socials: [],
  monthlyFee: null,
  cities: [],
}

/** The top navigation, in the order it reads on the page. */
export const siteNav = [
  { label: 'Order food', href: '/restaurants/near-me' },
  { label: 'For restaurants', href: '/for-restaurants' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'About', href: '/about' },
] as const

/** True when the owner gave at least one way to reach them. */
export function hasContactDetails(): boolean {
  return Boolean(ownerFacts.supportEmail || ownerFacts.phone || ownerFacts.address)
}

/** The registered company line, only when the owner gave it. */
export function companyLine(): string | null {
  const name = ownerFacts.companyName
  const rc = ownerFacts.rcNumber
  if (name && rc) return `${name}, RC ${rc}`
  if (name) return name
  if (rc) return `RC ${rc}`
  return null
}
