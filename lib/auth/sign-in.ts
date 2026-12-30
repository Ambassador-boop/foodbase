/**
 * Sign-in, in one place.
 *
 * Two routes use this: `/api/auth/sign-in` (the accounts host form) and
 * `/api/auth/login` (the old endpoint the Median app still calls). Both get the
 * same rules, the same messages and the same audit rows, because the logic is
 * here rather than copied.
 *
 * The rules that matter:
 *
 *  - A wrong password and an unknown email produce the same sentence, so sign-in
 *    cannot be used to find out who has an account.
 *  - An inactive account produces the same sentence for the same reason.
 *  - Rate limiting is per IP and per email, and the message says how many
 *    minutes are left rather than "try again".
 *  - The stored hash is upgraded to cost 12 on a successful sign-in.
 *  - The session's active role is chosen here: the person's own role if they
 *    hold it, otherwise their first role. More than one role sends them to
 *    accounts.foodbase.ng/choose.
 */

import { getOne, query } from '@/lib/db';
import { verifyAndMaybeRehash } from '@/lib/password';
import { RATE_LIMITS, checkRateLimit } from '@/lib/rate-limit';
import { recordAudit } from '@/lib/audit';
import { createSession, applySessionCookie, type Session } from '@/lib/session';
import { accountsUrl } from '@/lib/links';
import { defaultLandingPath, safeNextTarget } from '@/lib/hosts';
import { isRole, type Role } from '@/lib/permissions';
import { WRONG_CREDENTIALS_MESSAGE, signInRateLimitMessage } from '@/lib/auth/messages';

export const WRONG_CREDENTIALS = WRONG_CREDENTIALS_MESSAGE;

export interface SignInUser {
  id: string;
  email: string;
  role: string;
  name: string;
  businessId?: string;
}

export type SignInResult =
  | {
      ok: true;
      session: Session;
      user: SignInUser;
      roles: Role[];
      redirectUrl: string;
    }
  | { ok: false; status: number; code: string; message: string; retryAfterSeconds?: number };

/** Every role a person holds, falling back to the compatibility column. */
export async function rolesForUser(userId: string, fallbackRole: string): Promise<Role[]> {
  const rows = (await query('SELECT role FROM user_roles WHERE user_id = $1', [userId])) as unknown;
  const list = Array.isArray(rows) ? rows : ((rows as { rows?: unknown[] })?.rows ?? []);
  const roles = (list as Array<{ role?: string }>)
    .map((row) => row?.role)
    .filter((role): role is Role => isRole(role));
  if (roles.length === 0 && isRole(fallbackRole)) roles.push(fallbackRole);
  return roles;
}

/** The role a session starts as: the person's own role when they hold it. */
export function chooseActiveRole(roles: Role[], preferred: string | null | undefined): Role {
  if (isRole(preferred) && roles.includes(preferred)) return preferred;
  if (roles.includes('business_owner')) return 'business_owner';
  return roles[0] ?? 'customer';
}

export interface SignInInput {
  email: string;
  password: string;
  ip: string;
  userAgent: string | null;
  /** The `next` parameter, already read from the query string. */
  next?: string | null;
}

/**
 * Where to send someone after sign-in.
 *
 * `next` wins, but only when it points inside FoodBase (lib/hosts decides). A
 * person with several roles goes to the chooser instead, unless they were on
 * their way somewhere specific.
 */
export function postSignInRedirect(input: {
  activeRole: Role;
  roles: Role[];
  next?: string | null;
}): string {
  const safeNext = safeNextTarget(input.next ?? null);
  if (safeNext) return safeNext;
  if (input.roles.length > 1) return accountsUrl('/choose');
  return defaultLandingPath(input.activeRole);
}

export async function signInWithPassword(input: SignInInput): Promise<SignInResult> {
  const email = input.email.trim().toLowerCase();

  const ipLimit = await checkRateLimit(RATE_LIMITS.signInIp, input.ip);
  if (!ipLimit.allowed) {
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMITED',
      message: signInRateLimitMessage(ipLimit.retryAfterSeconds),
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    };
  }
  const emailLimit = await checkRateLimit(RATE_LIMITS.signInEmail, input.ip, { identifier: email });
  if (!emailLimit.allowed) {
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMITED',
      message: signInRateLimitMessage(emailLimit.retryAfterSeconds),
      retryAfterSeconds: emailLimit.retryAfterSeconds,
    };
  }

  const user = (await getOne(
    'SELECT id, email, first_name, last_name, password_hash, role::text AS role, admin_role, is_active FROM users WHERE lower(email) = $1',
    [email],
  )) as
    | {
        id: string;
        email: string;
        first_name: string | null;
        last_name: string | null;
        password_hash: string;
        role: string;
        admin_role: string | null;
        is_active: boolean | null;
      }
    | null;

  // The same sentence for "no such account" and "wrong password": anything else
  // tells an attacker which emails exist.
  if (!user) {
    await recordAudit({
      action: 'auth.sign_in_failed',
      targetType: 'email',
      targetId: null,
      metadata: { reason: 'unknown_email' },
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return { ok: false, status: 401, code: 'INVALID_CREDENTIALS', message: WRONG_CREDENTIALS };
  }

  const verified = await verifyAndMaybeRehash({ password: input.password, hash: user.password_hash });
  if (!verified.ok) {
    await recordAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'auth.sign_in_failed',
      targetType: 'user',
      targetId: user.id,
      metadata: { reason: 'wrong_password' },
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return { ok: false, status: 401, code: 'INVALID_CREDENTIALS', message: WRONG_CREDENTIALS };
  }

  if (user.is_active === false) {
    await recordAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'auth.sign_in_failed',
      targetType: 'user',
      targetId: user.id,
      metadata: { reason: 'inactive' },
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return { ok: false, status: 401, code: 'INVALID_CREDENTIALS', message: WRONG_CREDENTIALS };
  }

  // Upgrade a cost-10 hash to cost 12 without asking the person to do anything.
  if (verified.rehashed) {
    try {
      await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
        verified.rehashed,
        user.id,
      ]);
    } catch (error) {
      console.error('[sign-in] password rehash failed', error);
    }
  }

  const roles = await rolesForUser(user.id, user.role);
  const activeRole = chooseActiveRole(roles, user.role);

  const { session, token } = await createSession({
    userId: user.id,
    activeRole,
    ip: input.ip,
    userAgent: input.userAgent,
  });
  await applySessionCookie(token, activeRole);

  let businessId: string | undefined;
  if (activeRole === 'business_owner') {
    const business = await getOne('SELECT id FROM businesses WHERE owner_id = $1 ORDER BY created_at ASC LIMIT 1', [
      user.id,
    ]);
    businessId = business?.id;
  }

  await recordAudit({
    actorUserId: user.id,
    actorRole: activeRole,
    action: 'auth.sign_in',
    targetType: 'user',
    targetId: user.id,
    metadata: { roles, activeRole },
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return {
    ok: true,
    session,
    roles,
    user: {
      id: user.id,
      email: user.email,
      role: activeRole,
      name: [user.first_name, user.last_name].filter(Boolean).join(' ').trim(),
      businessId,
    },
    redirectUrl: postSignInRedirect({ activeRole, roles, next: input.next ?? null }),
  };
}
