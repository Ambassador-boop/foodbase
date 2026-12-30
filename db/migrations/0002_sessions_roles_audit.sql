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
