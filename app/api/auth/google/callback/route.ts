import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getOne, query } from '@/lib/db';
import { env } from '@/lib/env';
import { generateId } from '@/lib/utils-extended';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { applySessionCookie, createSession, type Session } from '@/lib/session';
import { defaultLandingPath, safeNextTarget } from '@/lib/hosts';
import { grantRole } from '@/lib/roles';
import { GOOGLE_STATE_COOKIE, GOOGLE_TOKEN_URL, GOOGLE_USERINFO_URL } from '@/lib/auth/google';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/google/callback
 *
 * Finishes the authorization code flow, then decides who this is:
 *
 *  - an identity already linked to a customer: sign in;
 *  - an email that belongs to a business owner or an admin: refused, with the
 *    message "That account signs in with a password." Google never creates or
 *    signs in a privileged account;
 *  - a new verified email: a customer account is created;
 *  - an existing customer: the Google identity is linked to it.
 *
 * The email must be verified by Google. The access token is exchanged over TLS
 * directly with Google, and the profile is read from Google's userinfo endpoint
 * with that token, so the identity is Google's answer rather than something the
 * browser could have written.
 */

interface GoogleProfile {
  sub: string;
  email?: string;
  email_verified?: boolean;
  given_name?: string;
  family_name?: string;
  name?: string;
}

/** A stored value that can never match a bcrypt comparison. */
const OAUTH_ONLY_PASSWORD = 'oauth-google-no-password';

function back(request: NextRequest, path: string, status: 303 | 307 = 303): NextResponse {
  return NextResponse.redirect(`${request.nextUrl.origin}${path}`, status);
}

export async function GET(request: NextRequest) {
  const jar = await cookies();
  const raw = jar.get(GOOGLE_STATE_COOKIE)?.value;
  jar.set(GOOGLE_STATE_COOKIE, '', { path: '/', maxAge: 0 });

  const error = request.nextUrl.searchParams.get('error');
  if (error) return back(request, '/sign-in?error=google_cancelled');

  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');
  if (!code || !state || !raw) return back(request, '/sign-in?error=google_failed');

  let handshake: { state?: string; verifier?: string; next?: string; redirectUri?: string };
  try {
    handshake = JSON.parse(raw);
  } catch {
    return back(request, '/sign-in?error=google_failed');
  }
  if (!handshake.state || handshake.state !== state || !handshake.verifier) {
    return back(request, '/sign-in?error=google_failed');
  }
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return back(request, '/sign-in?error=google_unavailable');
  }

  // 1. Code -> tokens.
  let accessToken: string;
  try {
    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        code,
        code_verifier: handshake.verifier,
        grant_type: 'authorization_code',
        redirect_uri: handshake.redirectUri || `${request.nextUrl.origin}/api/auth/google/callback`,
      }),
      cache: 'no-store',
    });
    if (!tokenResponse.ok) {
      console.error('[google] token exchange failed', tokenResponse.status);
      return back(request, '/sign-in?error=google_failed');
    }
    const tokens = (await tokenResponse.json()) as { access_token?: string };
    if (!tokens.access_token) return back(request, '/sign-in?error=google_failed');
    accessToken = tokens.access_token;
  } catch (fetchError) {
    console.error('[google] token exchange threw', fetchError);
    return back(request, '/sign-in?error=google_failed');
  }

  // 2. Token -> profile.
  let profile: GoogleProfile;
  try {
    const profileResponse = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (!profileResponse.ok) return back(request, '/sign-in?error=google_failed');
    profile = (await profileResponse.json()) as GoogleProfile;
  } catch {
    return back(request, '/sign-in?error=google_failed');
  }

  const email = (profile.email || '').trim().toLowerCase();
  if (!profile.sub || !email || profile.email_verified !== true) {
    // Unverified Google emails are not proof of anything.
    return back(request, '/sign-in?error=google_unverified');
  }

  const ip = clientIp(request);
  const userAgent = request.headers.get('user-agent');
  const next = safeNextTarget(handshake.next ?? null);

  try {
    // 3. Already linked?
    const linked = (await getOne(
      'SELECT user_id FROM oauth_identities WHERE provider = $1 AND provider_user_id = $2',
      ['google', profile.sub],
    )) as { user_id: string } | null;

    let userId = linked?.user_id ?? null;
    let created = false;

    if (!userId) {
      const existing = (await getOne(
        'SELECT id, role::text AS role, is_active FROM users WHERE lower(email) = $1',
        [email],
      )) as { id: string; role: string; is_active: boolean | null } | null;

      if (existing && (existing.role === 'admin' || existing.role === 'business_owner')) {
        await recordAudit({
          actorUserId: existing.id,
          actorRole: existing.role,
          action: 'auth.google_refused',
          targetType: 'user',
          targetId: existing.id,
          metadata: { reason: 'privileged_account' },
          ip,
          userAgent,
        });
        return back(request, '/sign-in?error=google_password_account');
      }

      if (existing) {
        userId = existing.id;
      } else {
        userId = generateId('usr');
        await query(
          `INSERT INTO users (id, email, password_hash, role, first_name, last_name, is_active, created_at, updated_at)
           VALUES ($1, $2, $3, 'customer', $4, $5, true, now(), now())`,
          [
            userId,
            email,
            OAUTH_ONLY_PASSWORD,
            profile.given_name || (profile.name || '').split(' ')[0] || 'Customer',
            profile.family_name || '',
          ],
        );
        created = true;
      }

      await query(
        `INSERT INTO oauth_identities (id, user_id, provider, provider_user_id, email)
         VALUES ($1, $2, 'google', $3, $4)
         ON CONFLICT (provider, provider_user_id) DO NOTHING`,
        [generateId('oauth'), userId, profile.sub, email],
      );
    }

    // Both role stores, written together. A Google sign-in that lands before
    // migration 0002 is applied still works on users.role, and the drift is
    // reported by GET /api/admin/health/roles.
    await grantRole(userId, 'customer', {
      source: 'google',
      ip,
      userAgent,
    }).catch((error: unknown) => {
      console.error('[google] role membership not written:', error);
    });

    const session: { session: Session; token: string } = await createSession({
      userId,
      activeRole: 'customer',
      ip,
      userAgent,
    });
    await applySessionCookie(session.token, 'customer');

    await recordAudit({
      actorUserId: userId,
      actorRole: 'customer',
      action: created ? 'auth.google_sign_up' : 'auth.google_sign_in',
      targetType: 'user',
      targetId: userId,
      metadata: { provider: 'google' },
      ip,
      userAgent,
    });

    return back(request, next ?? defaultLandingPath('customer'), 307);
  } catch (unexpected) {
    console.error('[google] callback failed', unexpected);
    return back(request, '/sign-in?error=google_failed');
  }
}
