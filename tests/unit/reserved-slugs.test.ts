import { describe, expect, it } from 'vitest';
import { RESERVED_SLUGS, RESERVED_SLUG_MESSAGE, isReservedSlug } from '@/lib/reserved-slugs';
import { RESERVED_SLUGS as RE_EXPORTED } from '@/lib/registration/validation';

/**
 * Reserved slugs.
 *
 * A restaurant lives at foodbase.ng/[slug], which is the same namespace as every
 * page the product serves. A restaurant called `pricing` would shadow the
 * pricing page; one called `accounts` would shadow the sign-in host's own paths.
 * The list is the boundary, so these tests check it against the brief and check
 * that the registration form reads the same list rather than a copy.
 */

/** The list the brief names, transcribed here independently of the source. */
const FROM_THE_BRIEF = [
  'accounts',
  'dash',
  'admin',
  'my',
  'www',
  'api',
  'app',
  'login',
  'sign-in',
  'sign-up',
  'security',
  'dashboard',
  'register',
  'restaurants',
  'pricing',
  'about',
  'privacy',
  'terms',
  'refund-policy',
  'cancellation-policy',
  'design',
  'h',
  'static',
  'assets',
  'help',
  'support',
  'status',
  'blog',
];

describe('the list', () => {
  it('contains every slug the brief names', () => {
    for (const slug of FROM_THE_BRIEF) {
      expect(isReservedSlug(slug)).toBe(true);
    }
  });

  it('has no duplicates', () => {
    expect(new Set(RESERVED_SLUGS).size).toBe(RESERVED_SLUGS.length);
  });

  it('is all lowercase and already slug-shaped', () => {
    for (const slug of RESERVED_SLUGS) {
      expect(slug).toBe(slug.toLowerCase());
      expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  it('is the same list the registration form reads', () => {
    // One list, imported. A copy would drift the first time a page is added.
    expect(RE_EXPORTED).toBe(RESERVED_SLUGS);
  });
});

describe('the check', () => {
  it('refuses a reserved slug', () => {
    expect(isReservedSlug('pricing')).toBe(true);
    expect(isReservedSlug('accounts')).toBe(true);
    expect(isReservedSlug('dashboard')).toBe(true);
  });

  it('refuses it whatever the case or surrounding space', () => {
    expect(isReservedSlug('Pricing')).toBe(true);
    expect(isReservedSlug('  ADMIN  ')).toBe(true);
    expect(isReservedSlug('Sign-Up')).toBe(true);
  });

  it('allows a normal restaurant slug', () => {
    for (const slug of ['mama-chops', 'the-place', 'jollof-house-2', 'buka']) {
      expect(isReservedSlug(slug)).toBe(false);
    }
  });

  it('does not match on a prefix or a suffix', () => {
    // `pricing-table` is a restaurant name, not the pricing page.
    expect(isReservedSlug('pricing-table')).toBe(false);
    expect(isReservedSlug('about-us')).toBe(false);
    expect(isReservedSlug('my-kitchen')).toBe(false);
    expect(isReservedSlug('admin-buka')).toBe(false);
  });

  it('treats an empty value as not reserved, and lets shape validation refuse it', () => {
    expect(isReservedSlug('')).toBe(false);
  });

  it('has one wording for the message', () => {
    expect(RESERVED_SLUG_MESSAGE).toBe('That address is reserved. Choose another.');
  });
});
