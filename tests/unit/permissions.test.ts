import { describe, expect, it } from 'vitest';
import {
  ADMIN_ROLES,
  ADMIN_ROLE_PERMISSIONS,
  PERMISSIONS,
  ROLES,
  can,
  isAdminRole,
  isPermission,
  isRole,
  permissionsForAdminRole,
  permissionsForSession,
  type AdminRole,
  type Permission,
} from '@/lib/permissions';

/**
 * The permission matrix.
 *
 * Written as the full matrix, every admin role against every permission, rather
 * than as one assertion per role. A permission added to lib/permissions.ts
 * without a decision here fails the "no permission is unaccounted for" test at
 * the bottom, which is the point: the matrix is the source of truth and this
 * file is the review of it.
 */

/** The matrix as the brief states it, transcribed independently of the source. */
const EXPECTED: Record<AdminRole, readonly string[]> = {
  owner: [
    'dashboard.view',
    'businesses.view',
    'businesses.manage',
    'transactions.view',
    'revenue.view',
    'revenue.withdraw',
    'withdrawals.view',
    'withdrawals.manage',
    'refunds.view',
    'sms.view',
    'sms.fund',
    'settings.view',
    'settings.manage',
    'users.view',
    'users.manage',
    'security.view',
    'audit.view',
  ],
  finance: [
    'dashboard.view',
    'businesses.view',
    'transactions.view',
    'revenue.view',
    'withdrawals.view',
    'withdrawals.manage',
    'refunds.view',
    'sms.view',
    'sms.fund',
  ],
  support: ['dashboard.view', 'businesses.view', 'transactions.view', 'refunds.view', 'withdrawals.view'],
  viewer: [
    'dashboard.view',
    'businesses.view',
    'transactions.view',
    'revenue.view',
    'withdrawals.view',
    'refunds.view',
    'sms.view',
  ],
};

describe('the permission list', () => {
  it('has the seventeen permissions the brief names, with no duplicates', () => {
    expect(PERMISSIONS).toHaveLength(17);
    expect(new Set(PERMISSIONS).size).toBe(17);
  });

  it('is written as resource.action', () => {
    for (const permission of PERMISSIONS) {
      expect(permission).toMatch(/^[a-z]+(\.[a-z]+)+$/);
    }
  });

  it('has four admin roles', () => {
    expect(ADMIN_ROLES).toEqual(['owner', 'finance', 'support', 'viewer']);
  });
});

describe('the matrix, role by role, permission by permission', () => {
  for (const role of ADMIN_ROLES) {
    for (const permission of PERMISSIONS) {
      const shouldHave = EXPECTED[role].includes(permission);
      it(`${role} ${shouldHave ? 'has' : 'does not have'} ${permission}`, () => {
        expect(can(role, permission)).toBe(shouldHave);
        if (shouldHave) expect(permissionsForAdminRole(role)).toContain(permission);
      });
    }
  }
});

describe('the invariants the matrix has to keep', () => {
  it('gives the owner every permission', () => {
    expect([...ADMIN_ROLE_PERMISSIONS.owner].sort()).toEqual([...PERMISSIONS].sort());
  });

  it('gives nobody a permission that is not in the list', () => {
    for (const role of ADMIN_ROLES) {
      for (const permission of ADMIN_ROLE_PERMISSIONS[role]) {
        expect(isPermission(permission)).toBe(true);
      }
    }
  });

  it('never gives a non-owner users.manage or settings.manage', () => {
    for (const role of ['finance', 'support', 'viewer'] as const) {
      expect(can(role, 'users.manage')).toBe(false);
      expect(can(role, 'settings.manage')).toBe(false);
    }
  });

  it('lets only the owner move money out of the platform', () => {
    expect(can('owner', 'revenue.withdraw')).toBe(true);
    for (const role of ['finance', 'support', 'viewer'] as const) {
      expect(can(role, 'revenue.withdraw')).toBe(false);
    }
  });

  it('gives support no way to fund SMS or change anything', () => {
    expect(can('support', 'sms.fund')).toBe(false);
    expect(can('support', 'businesses.manage')).toBe(false);
    expect(can('support', 'withdrawals.manage')).toBe(false);
  });

  it('gives viewer nothing that changes state', () => {
    const mutating = [
      'businesses.manage',
      'revenue.withdraw',
      'withdrawals.manage',
      'sms.fund',
      'settings.manage',
      'users.manage',
    ] as const satisfies readonly Permission[];
    for (const permission of mutating) {
      expect(can('viewer', permission)).toBe(false);
    }
  });

  it('gives finance the withdrawal queue but not the platform withdrawal', () => {
    expect(can('finance', 'withdrawals.manage')).toBe(true);
    expect(can('finance', 'revenue.withdraw')).toBe(false);
  });
});

describe('customers and business owners', () => {
  it('hold no admin permission at all', () => {
    for (const role of ['customer', 'business_owner'] as const) {
      const held = permissionsForSession({ roles: [role], activeRole: role, adminRole: null });
      expect(held).toEqual([]);
    }
  });

  it('are not given permissions by a stray admin_role', () => {
    // A business owner with admin_role left over from an old row must not inherit
    // the admin matrix: the active role decides, not the field. This is the check
    // requirePermission makes before it consults the matrix.
    for (const role of ['customer', 'business_owner'] as const) {
      expect(permissionsForSession({ roles: [role], activeRole: role, adminRole: 'owner' })).toEqual([]);
    }
  });
});

describe('an admin with no admin_role', () => {
  it('gets nothing rather than everything', () => {
    // Fail closed: a missing admin_role is a data problem, not a promotion.
    expect(permissionsForAdminRole(null)).toEqual([]);
    expect(permissionsForAdminRole(undefined)).toEqual([]);
    expect(permissionsForAdminRole('nonsense')).toEqual([]);
    expect(can(null, 'dashboard.view')).toBe(false);
    expect(permissionsForSession({ roles: ['admin'], activeRole: 'admin', adminRole: null })).toEqual([]);
  });
});

describe('the guards', () => {
  it('recognises the three roles', () => {
    expect(ROLES).toEqual(['customer', 'business_owner', 'admin']);
    for (const role of ROLES) expect(isRole(role)).toBe(true);
    expect(isRole('staff')).toBe(false);
    expect(isRole('Owner')).toBe(false);
  });

  it('recognises the four admin roles', () => {
    for (const role of ADMIN_ROLES) expect(isAdminRole(role)).toBe(true);
    expect(isAdminRole('superuser')).toBe(false);
    expect(isAdminRole(null)).toBe(false);
  });
});
