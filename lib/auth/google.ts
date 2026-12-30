/**
 * Google sign-in: the pieces that are not a route.
 *
 * The flow is the authorization code flow with PKCE, written against fetch. No
 * library, no SDK: two requests (token, then userinfo) and one cookie holding
 * the state and the verifier.
 */

import { createHash, randomBytes } from 'node:crypto';

/** The short-lived cookie holding state, verifier and the redirect URI. */
export const GOOGLE_STATE_COOKIE = 'fb_oauth';

export const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

/** base64url without padding, as PKCE requires. */
export function base64url(buffer: Buffer): string {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A verifier and its S256 challenge. */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

/** A state value: unpredictable, and compared on the way back. */
export function createState(): string {
  return base64url(randomBytes(16));
}
