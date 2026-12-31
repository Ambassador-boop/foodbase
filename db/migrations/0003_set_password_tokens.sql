-- 0003_set_password_tokens
--
-- Staff accounts are created by an admin without a password: the person is
-- emailed a link and chooses their own. The link carries a random token, and
-- only its SHA-256 is stored, so a database leak cannot be replayed.
--
-- The existing reset table is reused rather than a new one added: it already has
-- the user, the expiry and the single-use flag (`is_verified`), and the reset
-- route and page already read it. What it does not have is a place for a token
-- hash, or a way to say which kind of request a row is.
--
-- Additive and nullable only:
--   * `otp_code` becomes nullable, because a token row has no six-digit code;
--   * `token_hash` and `purpose` are new and nullable/defaulted.
-- Every row written before this migration keeps `purpose = 'reset'` and its code,
-- and the route still accepts it exactly as before.

BEGIN;

ALTER TABLE password_reset_otps
  ALTER COLUMN otp_code DROP NOT NULL;

ALTER TABLE password_reset_otps
  ADD COLUMN IF NOT EXISTS token_hash text;

ALTER TABLE password_reset_otps
  ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'reset';

-- Looking a token up by its hash is the only read on this column.
CREATE INDEX IF NOT EXISTS password_reset_otps_token_hash_idx
  ON password_reset_otps (token_hash)
  WHERE token_hash IS NOT NULL;

-- A row is one kind or the other, never neither: it carries a code or a hash.
ALTER TABLE password_reset_otps
  DROP CONSTRAINT IF EXISTS password_reset_otps_code_or_token;
ALTER TABLE password_reset_otps
  ADD CONSTRAINT password_reset_otps_code_or_token
  CHECK (otp_code IS NOT NULL OR token_hash IS NOT NULL);

-- Check query for the owner (read only, changes nothing):
--
--   SELECT column_name, is_nullable, data_type
--     FROM information_schema.columns
--    WHERE table_name = 'password_reset_otps'
--    ORDER BY ordinal_position;
--
-- Expected: id, user_id, email, otp_code (YES nullable), is_verified,
-- expires_at, created_at, token_hash (YES), purpose (NO, default 'reset').

COMMIT;
