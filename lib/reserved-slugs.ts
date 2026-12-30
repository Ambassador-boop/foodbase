/**
 * Restaurant slugs the platform keeps for itself.
 *
 * A restaurant lives at foodbase.ng/[slug], and that is the same namespace as
 * every page the product serves: a restaurant called "pricing" would shadow the
 * pricing page, and one called "accounts" would shadow the sign-in host's own
 * paths. So the list is not decoration, it is the boundary between a storefront
 * and the app.
 *
 * Used by restaurant registration (through lib/registration/validation.ts), the
 * live slug check, and any future slug edit. One list, so those three cannot
 * disagree.
 */

export const RESERVED_SLUGS = [
  // The five hosts and the internal rewrite space.
  'accounts',
  'dash',
  'admin',
  'my',
  'www',
  'h',
  // Infrastructure.
  'api',
  'app',
  'static',
  'assets',
  // Auth and account paths.
  'login',
  'sign-in',
  'sign-up',
  'account',
  'security',
  'forgot-password',
  'reset-password',
  'verify-email',
  // App paths.
  'dashboard',
  'register',
  'register-restaurant',
  'restaurants',
  'payment-success',
  // Public pages.
  'pricing',
  'about',
  'privacy',
  'terms',
  'refund-policy',
  'cancellation-policy',
  'design',
  'help',
  'support',
  'status',
  'blog',
] as const;

export type ReservedSlug = (typeof RESERVED_SLUGS)[number];

const RESERVED = new Set<string>(RESERVED_SLUGS);

/** True when the slug is one the platform keeps for itself. Case-insensitive. */
export function isReservedSlug(slug: string): boolean {
  return RESERVED.has(String(slug ?? '').trim().toLowerCase());
}

/** The sentence a form shows. One wording, so every form says the same thing. */
export const RESERVED_SLUG_MESSAGE = 'That address is reserved. Choose another.';
