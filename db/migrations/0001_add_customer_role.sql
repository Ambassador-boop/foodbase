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
