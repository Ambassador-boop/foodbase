-- 0003_set_password_tokens (down)
--
-- Removes the columns this migration added and puts `otp_code` back to NOT NULL.
--
-- The one thing this cannot do is invent codes for token rows: an invite that
-- was never used has no `otp_code`, and the NOT NULL below would fail. So the
-- unused token rows are deleted first, and the used ones (is_verified = true)
-- keep their user's password change and are dropped too, because they carry no
-- code either. A token row that was already spent has no value.
--
-- Run this only on a branch, and only after confirming nothing depends on the
-- invite links still sitting in inboxes.

BEGIN;

DELETE FROM password_reset_otps WHERE token_hash IS NOT NULL;

ALTER TABLE password_reset_otps
  DROP CONSTRAINT IF EXISTS password_reset_otps_code_or_token;

DROP INDEX IF EXISTS password_reset_otps_token_hash_idx;

ALTER TABLE password_reset_otps
  DROP COLUMN IF EXISTS purpose;

ALTER TABLE password_reset_otps
  DROP COLUMN IF EXISTS token_hash;

ALTER TABLE password_reset_otps
  ALTER COLUMN otp_code SET NOT NULL;

COMMIT;
