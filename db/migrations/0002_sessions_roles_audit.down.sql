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
