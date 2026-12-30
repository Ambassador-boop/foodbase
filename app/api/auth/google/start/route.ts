import { NextRequest, NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { oauthHandshakeCookieOptions } from '@/lib/session/cookie';
import { GOOGLE_AUTHORIZE_URL, GOOGLE_STATE_COOKIE, createPkcePair, createState } from '@/lib/auth/google';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/google/start
 *
 * Begins the authorization code flow with PKCE. The code verifier and the state
 * live in one short-lived HttpOnly cookie on this host, so the callback can
 * prove the response belongs to a request this browser started. Nothing is
 * stored server-side: the cookie is the whole state.
 */
export async function GET(request: NextRequest) {
  const clientId = env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(
      `${request.nextUrl.origin}/sign-in?error=google_unavailable`,
      307,
    );
  }

  const { verifier, challenge } = createPkcePair();
  const state = createState();
  const next = request.nextUrl.searchParams.get('next') ?? '';
  const redirectUri = `${request.nextUrl.origin}/api/auth/google/callback`;

  const authorize = new URL(GOOGLE_AUTHORIZE_URL);
  authorize.searchParams.set('client_id', clientId);
  authorize.searchParams.set('redirect_uri', redirectUri);
  authorize.searchParams.set('response_type', 'code');
  authorize.searchParams.set('scope', 'openid email profile');
  authorize.searchParams.set('state', state);
  authorize.searchParams.set('code_challenge', challenge);
  authorize.searchParams.set('code_challenge_method', 'S256');
  authorize.searchParams.set('prompt', 'select_account');

  const response = NextResponse.redirect(authorize.toString(), 307);
  response.cookies.set(
    GOOGLE_STATE_COOKIE,
    JSON.stringify({ state, verifier, next, redirectUri }),
    oauthHandshakeCookieOptions(env.isProduction),
  );
  return response;
}
