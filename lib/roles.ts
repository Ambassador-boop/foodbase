/**
 * Role membership, written in one place.
 *
 * A person's roles live in two tables, and before this module every route wrote
 * them itself:
 *
 *  - `users.role` is the original single-role column, still read by older code
 *    and by the compatibility layer in lib/auth.ts.
 *  - `user_roles` is the membership table a session reads, so one person can be
 *    a restaurant owner who also orders food.
 *
 * Two tables meant two writes, and two writes meant they could drift: a route
 * that inserted into `users` and forgot `user_roles` left a person who could
 * sign in but held no role, and a route that changed `users.role` left the
 * membership table describing somebody else. This module is the only place
 * either table is written, and each function writes both in one transaction and
 * records an audit row.
 *
 * The invariant, in one line: **`users.role` is always one of the roles the
 * person holds in `user_roles`**. `db/checks/roles_consistent.sql` lists anyone
 * who breaks it, and GET /api/admin/health/roles runs the same query.
 */

import { sql, getOne, rowsOf } from './db';
import { recordAudit } from './audit';
import { isRole, type Role } from './permissions';

export interface RoleChangeContext {
  /** Who made the change. Null for the system (a sign-up writing its own row). */
  actorUserId?: string | null;
  actorRole?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  /** Where the change came from, for the audit row: `sign_up`, `admin_users`. */
  source?: string;
}

export type RoleChangeResult =
  | { ok: true; role: Role; previous: Role | null; changed: boolean }
  | { ok: false; code: 'UNKNOWN_ROLE' | 'LAST_ROLE'; message: string };

const UNKNOWN: RoleChangeResult = {
  ok: false,
  code: 'UNKNOWN_ROLE',
  message: 'That is not a role a person can hold.',
};

const LAST: RoleChangeResult = {
  ok: false,
  code: 'LAST_ROLE',
  message: 'This is the only role the account holds. Add another before removing this one.',
};

/** The role currently mirrored in `users.role`, or null when the row is gone. */
async function currentRole(userId: string): Promise<Role | null> {
  const row = await getOne('SELECT role::text AS role FROM users WHERE id = $1', [userId]);
  const value = (row as { role?: string } | null)?.role;
  return value && isRole(value) ? value : null;
}

/**
 * The two writes, in one transaction.
 *
 * `sql.transaction` with the Neon HTTP driver runs the statements as a single
 * atomic batch: either both tables move or neither does.
 */
async function commit(userId: string, role: Role, mirror: 'if-orphaned' | 'always') {
  const statements = [
    // The membership itself. Idempotent, so a double grant is harmless.
    sql`INSERT INTO user_roles (user_id, role) VALUES (${userId}, ${role})
        ON CONFLICT (user_id, role) DO NOTHING`,
  ];

  if (mirror === 'always') {
    statements.push(sql`UPDATE users SET role = ${role}, updated_at = now() WHERE id = ${userId}`);
  }

  if (mirror === 'if-orphaned') {
    // Repair only: if `users.role` is already one of the person's roles, leave
    // it. That is what stops granting a second role from silently changing the
    // one they sign in with.
    statements.push(sql`UPDATE users u
                           SET role = ${role}, updated_at = now()
                         WHERE u.id = ${userId}
                           AND NOT EXISTS (
                                 SELECT 1 FROM user_roles ur
                                  WHERE ur.user_id = u.id AND ur.role = u.role
                               )`);
  }

  await sql.transaction(statements);
}

async function audit(
  input: {
    userId: string;
    role: Role;
    previous: Role | null;
    change: 'granted' | 'revoked' | 'primary';
  },
  context: RoleChangeContext,
) {
  await recordAudit({
    actorUserId: context.actorUserId ?? null,
    actorRole: context.actorRole ?? null,
    action: 'auth.role_changed',
    targetType: 'user',
    targetId: input.userId,
    metadata: {
      change: input.change,
      role: input.role,
      from: input.previous,
      source: context.source ?? null,
    },
    ip: context.ip ?? null,
    userAgent: context.userAgent ?? null,
  });
}

/**
 * Give someone a role. Keeps every role they already hold.
 *
 * `users.role` moves only when it does not name a role they hold, so granting
 * `customer` to a restaurant owner does not change the role they sign in with.
 */
export async function grantRole(
  userId: string,
  role: Role,
  context: RoleChangeContext = {},
): Promise<RoleChangeResult> {
  if (!isRole(role)) return UNKNOWN;
  const previous = await currentRole(userId);
  if (!previous) return UNKNOWN;

  await commit(userId, role, 'if-orphaned');
  await audit({ userId, role, previous, change: 'granted' }, context);
  return { ok: true, role, previous, changed: previous !== role };
}

/**
 * Take a role away. Refuses to remove the last one: `users.role` is NOT NULL and
 * an account with no role could sign in and do nothing.
 */
export async function revokeRole(
  userId: string,
  role: Role,
  context: RoleChangeContext = {},
): Promise<RoleChangeResult> {
  if (!isRole(role)) return UNKNOWN;
  const previous = await currentRole(userId);
  if (!previous) return UNKNOWN;

  const held = rowsOf<{ role: string }>(
    await sql`SELECT role::text AS role FROM user_roles WHERE user_id = ${userId}`,
  );
  if (held.length <= 1 && held.some((row) => row.role === role)) return LAST;

  await sql.transaction([
    sql`DELETE FROM user_roles WHERE user_id = ${userId} AND role = ${role}`,
    sql`UPDATE users u
           SET role = COALESCE(
                 (SELECT ur.role FROM user_roles ur
                   WHERE ur.user_id = u.id AND ur.role <> ${role}
                   ORDER BY ur.role LIMIT 1),
                 u.role
               ),
               updated_at = now()
         WHERE u.id = ${userId}
           AND u.role = ${role}`,
  ]);

  await audit({ userId, role, previous, change: 'revoked' }, context);
  return { ok: true, role, previous, changed: true };
}

/**
 * Make `role` the one this account signs in as, and make sure they hold it.
 *
 * This is what an admin changing somebody's role calls: the membership is added
 * if it is missing, `users.role` is set either way, and any other memberships
 * are left alone.
 */
export async function setPrimaryRole(
  userId: string,
  role: Role,
  context: RoleChangeContext = {},
): Promise<RoleChangeResult> {
  if (!isRole(role)) return UNKNOWN;
  const previous = await currentRole(userId);
  if (!previous) return UNKNOWN;

  await commit(userId, role, 'always');
  if (previous !== role) await audit({ userId, role, previous, change: 'primary' }, context);
  return { ok: true, role, previous, changed: previous !== role };
}

/**
 * The consistency check, as SQL.
 *
 * It is a constant so the route and the file in `db/checks/` cannot disagree:
 * `tests/unit/roles.test.ts` reads the file and compares it to this string.
 *
 * Read only. It lists:
 *
 *  - every user whose `users.role` is not among their `user_roles` rows;
 *  - every user whose single `user_roles` row disagrees with `users.role`
 *    (a subset of the first, listed separately because it is the case that
 *    usually means a half-finished write).
 */
export const ROLES_CONSISTENT_SQL = `-- Lists users whose two role stores disagree. Read only.
WITH held AS (
  SELECT u.id,
         u.email,
         u.role::text AS users_role,
         COALESCE(array_agg(ur.role::text ORDER BY ur.role::text)
                    FILTER (WHERE ur.role IS NOT NULL), ARRAY[]::text[]) AS user_roles
    FROM users u
    LEFT JOIN user_roles ur ON ur.user_id = u.id
   GROUP BY u.id, u.email, u.role
)
SELECT id,
       email,
       users_role,
       user_roles,
       CASE
         WHEN cardinality(user_roles) = 0 THEN 'no user_roles row'
         WHEN users_role <> ALL (user_roles) THEN 'users.role is not held'
         WHEN cardinality(user_roles) = 1 AND user_roles[1] <> users_role
           THEN 'the only user_roles row disagrees'
         ELSE 'consistent'
       END AS problem
  FROM held
 WHERE cardinality(user_roles) = 0
    OR users_role <> ALL (user_roles)
    OR (cardinality(user_roles) = 1 AND user_roles[1] <> users_role)
 ORDER BY email;
`;

export interface RoleInconsistency {
  id: string;
  email: string;
  users_role: string;
  user_roles: string[];
  problem: string;
}

/** Run the check. Read only; the route that calls it is GET. */
export async function findRoleInconsistencies(): Promise<RoleInconsistency[]> {
  const raw = await sql.query(ROLES_CONSISTENT_SQL, []);
  return rowsOf<RoleInconsistency>(raw);
}
