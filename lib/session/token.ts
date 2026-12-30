/**
 * The session token: signing, verifying, hashing.
 *
 * The cookie carries a signed JWT (jose, HS256) whose payload is deliberately
 * tiny: the session id and the issue time, nothing else. No role, no email, no
 * user id. Everything that matters is looked up from the database on every
 * request, so revoking a session, changing a role or disabling an account takes
 * effect immediately instead of when a token happens to expire.
 *
 * There is no `exp` claim on purpose: absolute and idle expiry are columns on
 * the session row, which is the only place they can be enforced without trusting
 * the client. The signature still proves the token was issued here.
 *
 * Only a SHA-256 hash of the token is stored, so a database leak cannot be
 * replayed as a cookie.
 */

import { createHash } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_TOKEN_ALG = 'HS256';

export interface SessionTokenPayload {
  sid: string;
  issuedAt: Date;
}

function key(secret: string): Uint8Array {
  if (!secret) throw new Error('A session signing secret is required');
  return new TextEncoder().encode(secret);
}

/** Sign a token for one session id. */
export async function signSessionToken(input: {
  sid: string;
  secret: string;
  issuedAt?: Date;
}): Promise<string> {
  const issuedAt = input.issuedAt ?? new Date();
  return new SignJWT({ sid: input.sid })
    .setProtectedHeader({ alg: SESSION_TOKEN_ALG })
    .setIssuedAt(Math.floor(issuedAt.getTime() / 1000))
    .sign(key(input.secret));
}

/**
 * Verify a session token.
 *
 * Returns null for anything that is not a token this app signed, and null for a
 * token with no `sid`: that shape is a legacy token, and it is handled by
 * lib/session/legacy.ts instead.
 */
export async function verifySessionToken(input: {
  token: string;
  secret: string;
}): Promise<SessionTokenPayload | null> {
  try {
    const verified = await jwtVerify(input.token, key(input.secret), {
      algorithms: [SESSION_TOKEN_ALG],
    });
    const sid = verified.payload.sid;
    if (typeof sid !== 'string' || !sid) return null;
    const issuedAt = verified.payload.iat ? new Date(verified.payload.iat * 1000) : new Date(0);
    return { sid, issuedAt };
  } catch {
    return null;
  }
}

/** SHA-256 of the token, hex. What sessions.token_hash stores. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Constant-time-ish comparison of two hex hashes. */
export function hashesMatch(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}
