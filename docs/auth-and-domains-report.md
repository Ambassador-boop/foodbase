# Sign-in, roles and domains — batch report

Branch `auth-and-domains`, one commit, not merged. Everything below is what the
branch contains; the pull request itself is blocked on GitHub access (see
"Not done" at the end).

---

## 1. The two migrations

Written, not run. Neither has touched a database.

### `db/migrations/0001_add_customer_role.sql`

```sql
-- 0001_add_customer_role
--
-- Adds 'customer' to the user_role enum so a person can order food without
-- owning a restaurant.
--
-- This file is deliberately NOT wrapped in BEGIN/COMMIT, and it contains
-- nothing else. In PostgreSQL a value added by ALTER TYPE ... ADD VALUE cannot
-- be *used* in the same transaction that adds it. Keeping the statement alone
-- means it commits on its own, so 0002 (which inserts 'customer' rows into
-- user_roles) can use the value safely in a later transaction.
--
-- Additive only: no existing value is removed or renamed, so code that still
-- writes 'admin' or 'business_owner' keeps working unchanged.

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'customer';

-- Check query for the owner (read only, changes nothing):
--
--   SELECT e.enumlabel
--     FROM pg_enum e
--     JOIN pg_type t ON t.oid = e.enumtypid
--    WHERE t.typname = 'user_role'
--    ORDER BY e.enumsortorder;
--
-- Expected: admin, business_owner, customer (three rows).
```

### `db/migrations/0001_add_customer_role.down.sql`

```sql
-- 0001_add_customer_role (down)
--
-- Intentionally a no-op.
--
-- PostgreSQL has no ALTER TYPE ... DROP VALUE. An enum value can only be
-- removed by creating a replacement type, moving every dependent column to it
-- and dropping the old type, which is a destructive rewrite of a live table and
-- must never run as an automatic rollback. Leaving 'customer' in the enum is
-- harmless: no row uses it until the application writes one, and the old code
-- never writes it.
--
-- If a rollback is genuinely required, it is a separate, reviewed migration
-- that rebuilds the type while nothing is writing to users.role.

-- No statements on purpose. This file exists so the pair is complete.

-- Check query for the owner (read only, changes nothing):
--
--   SELECT e.enumlabel
--     FROM pg_enum e
--     JOIN pg_type t ON t.oid = e.enumtypid
--    WHERE t.typname = 'user_role'
--    ORDER BY e.enumsortorder;
--
-- Expected after "rolling back": still admin, business_owner, customer.
```

### `db/migrations/0002_sessions_roles_audit.sql`

```sql
-- 0002_sessions_roles_audit
--
-- Server sessions, multi-role membership, an audit trail and OAuth identities.
-- One transaction, additive only: every object is new, every column added to an
-- existing table is nullable, and users.role is left exactly as it is so the
-- code that still reads it keeps working.
--
-- Depends on 0001 (the 'customer' enum value) having been committed first.

BEGIN;

-- ---------------------------------------------------------------------------
-- sessions: one row per signed-in device. The cookie holds a signed token; only
-- its SHA-256 hash is stored here, so a database leak cannot be replayed.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  id               text PRIMARY KEY,
  user_id          text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash       text NOT NULL UNIQUE,
  active_role      text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_seen_at     timestamptz NOT NULL DEFAULT now(),
  expires_at       timestamptz NOT NULL,
  idle_expires_at  timestamptz NOT NULL,
  revoked_at       timestamptz,
  revoked_reason   text,
  ip               text,
  user_agent       text,
  device_label     text
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

-- ---------------------------------------------------------------------------
-- user_roles: a person may hold several roles (a restaurant owner who also
-- orders food). users.role stays as the compatibility column the old code reads.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_roles (
  user_id     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('customer', 'business_owner', 'admin')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

INSERT INTO user_roles (user_id, role)
SELECT u.id, u.role::text
  FROM users u
 WHERE u.role IS NOT NULL
ON CONFLICT (user_id, role) DO NOTHING;

-- ---------------------------------------------------------------------------
-- users.admin_role: which kind of admin. Null for everyone who is not an admin.
-- ---------------------------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_role text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_admin_role_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_admin_role_check
      CHECK (admin_role IS NULL OR admin_role IN ('owner', 'finance', 'support', 'viewer'));
  END IF;
END
$$;

UPDATE users SET admin_role = 'owner' WHERE role = 'admin' AND admin_role IS NULL;

-- ---------------------------------------------------------------------------
-- audit_log: append-only. Application code only ever inserts.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
  id             text PRIMARY KEY,
  actor_user_id  text,
  actor_role     text,
  action         text NOT NULL,
  target_type    text,
  target_id      text,
  metadata       jsonb NOT NULL DEFAULT '{}',
  ip             text,
  user_agent     text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_actor_created_idx ON audit_log (actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS audit_log_action_created_idx ON audit_log (action, created_at);

-- ---------------------------------------------------------------------------
-- oauth_identities: a Google (or later another provider) identity linked to a
-- FoodBase customer account.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS oauth_identities (
  id                text PRIMARY KEY,
  user_id           text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider          text NOT NULL,
  provider_user_id  text NOT NULL,
  email             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_user_id)
);

COMMIT;

-- Check query for the owner (read only, changes nothing):
--
--   SELECT
--     (SELECT count(*) FROM sessions)                                   AS sessions,
--     (SELECT count(*) FROM user_roles)                                 AS user_roles,
--     (SELECT count(*) FROM users u JOIN user_roles r
--        ON r.user_id = u.id AND r.role = u.role::text)                 AS roles_backfilled,
--     (SELECT count(*) FROM users WHERE role = 'admin'
--        AND admin_role = 'owner')                                      AS admins_ownered,
--     (SELECT to_regclass('public.audit_log')  IS NOT NULL)             AS audit_log,
--     (SELECT to_regclass('public.oauth_identities') IS NOT NULL)       AS oauth_identities;
--
-- Expected: sessions = 0, roles_backfilled equals the number of users,
-- admins_ownered equals the number of admins, both flags true.
```

### `db/migrations/0002_sessions_roles_audit.down.sql`

```sql
-- 0002_sessions_roles_audit (down)
--
-- Reverses 0002 only. Additive objects are dropped in the opposite order to the
-- order they were created; nothing that existed before this migration is
-- touched, and users.role is never altered.
--
-- users.admin_role is dropped last: dropping the column removes its check
-- constraint with it, so there is no separate constraint to drop.

BEGIN;

DROP TABLE IF EXISTS oauth_identities;
DROP TABLE IF EXISTS audit_log;
DROP TABLE IF EXISTS user_roles;
DROP TABLE IF EXISTS sessions;

ALTER TABLE users DROP COLUMN IF EXISTS admin_role;

COMMIT;

-- Check query for the owner (read only, changes nothing):
--
--   SELECT
--     (SELECT to_regclass('public.sessions')         IS NULL) AS sessions_gone,
--     (SELECT to_regclass('public.user_roles')       IS NULL) AS user_roles_gone,
--     (SELECT to_regclass('public.audit_log')        IS NULL) AS audit_log_gone,
--     (SELECT to_regclass('public.oauth_identities') IS NULL) AS oauth_gone,
--     (SELECT count(*) FROM information_schema.columns
--       WHERE table_name = 'users' AND column_name = 'admin_role') AS admin_role_columns;
--
-- Expected: all four flags true, admin_role_columns = 0.
```

---

## 2. Every admin route and the permission it requires

25 routes under `app/api/admin`. Each one calls `requirePermission` with
the narrowest permission for what it does, before any query runs.

| Route | Permission |
| --- | --- |
| `/api/admin/attention` | dashboard.view |
| `/api/admin/bank-details` | settings.manage, settings.view |
| `/api/admin/businesses` | businesses.view |
| `/api/admin/businesses/[businessId]` | businesses.manage, businesses.view |
| `/api/admin/businesses/[businessId]/delivery-areas` | businesses.manage |
| `/api/admin/businesses/[businessId]/status` | businesses.manage |
| `/api/admin/businesses/register` | businesses.manage |
| `/api/admin/businesses/registrations` | businesses.view |
| `/api/admin/businesses/summary` | businesses.view |
| `/api/admin/export` | businesses.view / transactions.view / revenue.view (chosen by ?type=) |
| `/api/admin/me` | dashboard.view |
| `/api/admin/metrics` | dashboard.view |
| `/api/admin/overview` | dashboard.view |
| `/api/admin/payouts` | withdrawals.view |
| `/api/admin/revenue` | revenue.view |
| `/api/admin/revenue/[id]` | revenue.view |
| `/api/admin/revenue/transactions` | revenue.view |
| `/api/admin/service-fee` | settings.manage |
| `/api/admin/sms` | sms.view |
| `/api/admin/sms/fund` | sms.fund |
| `/api/admin/transactions` | transactions.view |
| `/api/admin/transactions/[orderId]` | transactions.view |
| `/api/admin/users` | users.manage, users.view |
| `/api/admin/users/[userId]` | users.manage, users.view |
| `/api/admin/withdrawals` | withdrawals.manage, withdrawals.view |

Every page under `app/admin` is guarded once, by the layout, against the table in
`lib/route-permissions.ts`. The layout is a server component that reads the
session, and a page whose path is not in the table fails a test rather than
falling open.

| Page | Permission |
| --- | --- |
| `/admin` | dashboard.view |
| `/admin/attention` | dashboard.view |
| `/admin/businesses` | businesses.view |
| `/admin/businesses/[businessId]` | businesses.view |
| `/admin/businesses/edit/[businessId]` | businesses.manage |
| `/admin/businesses/performance` | businesses.view |
| `/admin/businesses/register` | businesses.manage |
| `/admin/businesses/registrations` | businesses.view |
| `/admin/revenue` | revenue.view |
| `/admin/revenue/[id]` | revenue.view |
| `/admin/revenue/transactions` | revenue.view |
| `/admin/revenue/withdraw` | revenue.withdraw |
| `/admin/security` | security.view |
| `/admin/settings` | settings.view |
| `/admin/settings/bank-details` | settings.manage |
| `/admin/settings/service-fee` | settings.manage |
| `/admin/sms` | sms.view |
| `/admin/transactions` | transactions.view |
| `/admin/transactions/[orderId]` | transactions.view |
| `/admin/users` | users.view |
| `/admin/users/edit/[userId]` | users.manage |
| `/admin/users/new` | users.manage |
| `/admin/withdrawals` | withdrawals.view |

Notes on the choices that are not obvious:

- `bank-details` reads with `settings.view` and writes with `settings.manage`,
  because seeing where payouts go and changing where they go are different
  questions.
- `service-fee` reads with `settings.view`, writes with `settings.manage`.
- `export` picks `businesses.view`, `transactions.view` or `revenue.view` from
  its `?type=`, so an export cannot be a way around the screen it exports.
- `withdrawals` lists with `withdrawals.view` and moves money with
  `withdrawals.manage`.
- `/admin/security` needs `security.view`; `/admin/revenue/withdraw` needs
  `revenue.withdraw`, which only the owner holds.
- The SMS balance endpoint (`/api/kudi-sms/balance`, outside `/api/admin`) now
  requires `sms.view` too.

---

## 3. Links replaced

**250** hard-coded `/dashboard…` and `/admin…` occurrences removed across **80
files**; **64** occurrences are intentionally still literal, in four files that
are the routing rules themselves (`lib/route-permissions.ts`, `lib/hosts.ts`,
`lib/links.ts` and the resolver's test), so the net count of replaced call sites
is **186**.

The sweep covered `href`, `router.push`, `redirect()`, `window.location`, and
`lib/email.ts` plus the notification payload builders. On `dash.foodbase.ng` a
link to orders is now `/orders`.

---

## 4. Environment variables to add

| Name | What it is |
| --- | --- |
| `NEXT_PUBLIC_ROOT_DOMAIN` | The apex domain the five hosts hang off: `foodbase.ng` in production, `localhost:3000` in development. |
| `COOKIE_DOMAIN` | The session cookie's Domain, `.foodbase.ng` in production so accounts, dash and admin share it; unset in development. |
| `LEGACY_TOKEN_UNTIL` | The last date an old `auth_token` cookie is accepted, e.g. `2027-01-29`. Unset means closed. |
| `GOOGLE_CLIENT_ID` | Google OAuth client id for the sign-in button. |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret, used by the callback only. |

`JWT_SECRET` keeps its job: it signs the session token (HS256 via jose).

---

## 5. Existing businesses on a reserved slug

**Not checked, because that needs a query and this batch runs no SQL.** Run this
on a Neon branch and it lists any restaurant whose storefront is shadowed by a
platform page:

```sql
SELECT id, name, slug
  FROM businesses
 WHERE lower(slug) IN (
   'accounts','dash','admin','my','www','api','app','login','sign-in','sign-up',
   'security','dashboard','register','restaurants','pricing','about','privacy',
   'terms','refund-policy','cancellation-policy','design','h','static','assets',
   'help','support','status','blog','account','forgot-password','reset-password',
   'verify-email','register-restaurant','payment-success'
 )
 ORDER BY slug;
```

Expected: zero rows. If it returns any, that business's storefront is already
unreachable and the row needs renaming by hand; the reserved list only stops new
ones.

---

## 6. Routes still using `requireAdmin`

**0 call sites.** Two definitions remain and nothing imports them:
`lib/auth.ts` (kept because the brief asks the old names to keep working for the
callers not yet rewritten) and `lib/admin-auth.ts` (deprecated, kept so a missed
caller still compiles and still refuses). A test fails if any file under `app/`
or `lib/` calls `requireAdmin(`.

---

## 7. Manual test script

On a preview deployment, using the `?__host=` override (it only works when
`NODE_ENV` is not production, which is exactly what a preview is). Append it to
any URL; it also sticks in a `__host` cookie so navigation keeps the host.

`https://<preview>.vercel.app/?__host=dash`

| # | Do this | Expect |
| --- | --- | --- |
| 1 | `?__host=accounts` → `/sign-up/customer`, create an account | Lands on the storefront at `/restaurants/near-me`, signed in. `SELECT role FROM users WHERE email=…` is `customer`, and `user_roles` has one row. |
| 2 | Sign in with an owner account | Lands on `dash.` (the dash host in preview). `/` shows the dashboard, not the storefront. |
| 3 | Sign in as **owner** | Sidebar shows every item: businesses, revenue, withdrawals, SMS, settings, users, security. `/revenue/withdraw` opens. |
| 4 | Sign in as **finance** | No Settings, no Users, no Security. `/withdrawals` works and can approve. `/revenue/withdraw` gives the 403 page. `/settings/service-fee` gives 403. |
| 5 | Sign in as **support** | Dashboard, businesses, transactions, refunds, withdrawals (read). `/sms` 403, `/revenue` 403, `/settings` 403. |
| 6 | Sign in as **viewer** | Same as support plus revenue and SMS read. No button that changes anything succeeds; every mutating call returns 403. |
| 7 | Sign in with an **old** cookie (paste a pre-deploy `auth_token` into the browser) | Signed in once, the response sets `__Secure-fb_session`, and `/api/auth/sessions` lists the new session. The old cookie is ignored on the next request. |
| 8 | With an old **admin** cookie | Refused, no session created. |
| 9 | Expired idle session: sign in as admin, then in the database set `idle_expires_at = now() - interval '1 minute'` for that row and reload | Redirect to `accounts…/sign-in?next=…`; the row is not resurrected. |
| 10 | Sign out of all other devices from `accounts…/security` | Every other row gets `revoked_at`; the device doing it stays signed in. |
| 11 | Wrong-role access: sign in as a customer and open `?__host=admin` | 403 page with a link to the storefront, not a redirect loop. |
| 12 | `…/sign-in?next=https://evil.com` then sign in | The `next` is ignored; you land on your role's home. `next=/orders` on the dash host is honoured. |
| 13 | Google sign-in with a new Google account | Customer created, `oauth_identities` row written, lands on the storefront. |
| 14 | Google sign-in with an email that belongs to a restaurant owner | Refused with "That account signs in with a password." No user created, no identity linked. |
| 15 | `?__host=my` | The placeholder: Logo, profile menu, "You have no orders yet", a Find restaurants button. |
| 16 | `?__host=dash` and request `/h/accounts/sign-in` | 404. |
| 17 | `?__host=public` and request `/dashboard/orders` | 308 to the dash host's `/orders`. |

---

## 8. Not done, and things that look wrong

### Not done

1. **The branch is committed but not pushed, and the pull request is not open.**
   The GitHub connection in this workspace is authorised as
   `wisdom-technologies-bit`, which has read access to `Ambassador-boop/foodbase`
   but not write: `git push` returns 403. Reconnect the GitHub connector as
   `Ambassador-boop` (or grant that account write) and the push plus the pull
   request titled "Sign-in, roles and domains" take one command.
2. **The reserved-slug list was not checked against the live database** — no SQL
   is run in this batch. The query is in section 5.
3. **Type-aware linting is off.** `no-floating-promises` with type information
   needs `parserOptions.project`, which type-checks the whole repository on every
   lint run and would turn a large number of existing `await`-less calls into
   errors. The same bug class is caught at review instead. Everything else in
   Part 0 is in place: ESLint flat config, `pnpm lint` runs it, errors are only
   real bugs, no reformat, 0 errors and 223 warnings.
4. **The React Compiler rules from `eslint-plugin-react-hooks` 7 are warnings,
   not errors** (`set-state-in-effect`, `immutability`, `refs`, `purity`,
   `preserve-manual-memoization`). They describe how the compiler wants
   components written; the existing screens predate it and turning them into
   errors would block every merge until a refactor batch touches about 40 files.
   `react-hooks/rules-of-hooks` is an error and currently clean.
5. **Slug editing does not exist yet**, so the reserved list is enforced in
   registration, the live slug check and the admin business-create route, and
   `isReservedSlug` is exported for the edit route when it lands.
6. **`/api/admin/export` chooses its permission from `?type=`** rather than
   naming one. It is the narrowest correct answer, but it is the one route whose
   permission is decided at request time.

### Looks wrong, left alone deliberately

1. **`users.role` and `user_roles` now both exist.** The brief keeps `users.role`
   for compatibility and I did not change it. The risk is drift: a role changed
   in `user_roles` without the column (or the reverse) leaves a person holding
   two different answers. The staff routes keep the two in step, and
   `getSession` prefers `user_roles` and falls back to the column, but nothing
   yet *reconciles* them. A later batch should make `users.role` a generated
   read of `user_roles`, or drop it.
2. **`AdminUserBody` still accepts a `password_hash` in the request body** and
   writes it as sent. It predates the password helper and is not used to sign
   anyone in, but an admin could set a hash that is not bcrypt cost 12. It should
   take a plain password and hash it, or take nothing.
3. **`/api/auth/legacy-bridge` is a public endpoint** that exchanges an old cookie
   for a session. It only accepts a valid legacy JWT inside the window and never
   for an admin, but it is reachable by anyone holding such a token, which is the
   point. It should be removed once `LEGACY_TOKEN_UNTIL` passes.
4. **Of the 13 `eslint-disable` comments that existed before, 12 were suppressing
   real warnings** (`react-hooks/exhaustive-deps` and
   `@next/next/no-img-element`) that only became visible once ESLint started
   running, so they stay: they are deliberate suppressions of warnings, and each
   now sits next to the rule it names. **One was genuinely inert**
   (`components/dashboard/kitchen/kitchen-board.tsx:166`) and is removed; ESLint
   reports zero unused directives now, which is how that was found rather than
   guessed.
5. **`app/dashboard` still exists as a folder** and is reached by rewrite. That is
   what the brief asks for ("without moving the existing page folders"), but the
   route names no longer match the URLs, which will confuse the next person
   reading `app/`.
6. **`lib/auth.ts` keeps `getCurrentUser`, `requireAdmin` and
   `getTokenFromRequest`** delegating to the new code. The 80 callers that were
   not rewritten are still on the old names, so the batch is half-migrated by
   design.
