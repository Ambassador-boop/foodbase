import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AdminUserBody } from '@/app/api/admin/users/route';
import { AdminUserUpdateBody } from '@/app/api/admin/users/[userId]/route';

/**
 * What the admin user routes will and will not accept.
 *
 * The rule from the brief: `password_hash` is not part of the input, and a
 * request that carries it is refused rather than quietly stripped. `.strict()`
 * is what does that, and these tests are what stop somebody removing it.
 *
 * The schemas are imported from the routes themselves, so this is the real
 * validation the handler runs, not a copy.
 */

const valid = {
  first_name: 'Ada',
  last_name: 'Okafor',
  email: 'ada@example.com',
  phone: '+2348000000000',
  role: 'customer' as const,
};

describe('POST /api/admin/users', () => {
  it('accepts the fields the brief lists', () => {
    const parsed = AdminUserBody.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it('refuses a body that carries password_hash', () => {
    const parsed = AdminUserBody.safeParse({ ...valid, password_hash: '$2b$12$abcdefghijklmnop' });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      // 422 comes from parseBody seeing a failed parse; the field is named so the
      // admin form can point at it.
      expect(JSON.stringify(parsed.error.issues)).toContain('password_hash');
    }
  });

  it('refuses password_hash even when it is null or empty', () => {
    expect(AdminUserBody.safeParse({ ...valid, password_hash: null }).success).toBe(false);
    expect(AdminUserBody.safeParse({ ...valid, password_hash: '' }).success).toBe(false);
  });

  it('accepts an admin with an admin_role', () => {
    expect(AdminUserBody.safeParse({ ...valid, role: 'admin', admin_role: 'finance' }).success).toBe(true);
  });

  it('refuses a role the user_role enum does not have', () => {
    // 'staff' was in the old body and failed at the insert instead.
    expect(AdminUserBody.safeParse({ ...valid, role: 'staff' }).success).toBe(false);
  });
});

describe('PUT /api/admin/users/[userId]', () => {
  const update = { ...valid, is_active: true };

  it('accepts a normal edit', () => {
    expect(AdminUserUpdateBody.safeParse(update).success).toBe(true);
  });

  it('refuses a body that carries password_hash', () => {
    expect(AdminUserUpdateBody.safeParse({ ...update, password_hash: '$2b$12$x' }).success).toBe(false);
  });
});

describe('the create route', () => {
  const source = readFileSync(join(process.cwd(), 'app/api/admin/users/route.ts'), 'utf8');

  it('creates the account with no password at all', () => {
    expect(source).toContain('password_hash');
    expect(source).toMatch(/VALUES \(\$1, \$2, \$3, \$4, \$5, \$6, \$7, NULL, \$8, NOW\(\), NOW\(\)\)/);
  });

  it('sends the set-password link and writes both role stores', () => {
    expect(source).toContain('createSetPasswordInvite');
    expect(source).toContain('setPrimaryRole');
    expect(source).toContain('admin.user_invited');
  });

  it('lets only an owner hand out an admin role', () => {
    expect(source).toContain("auth.session.adminRole !== 'owner'");
  });
});
