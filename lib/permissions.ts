/**
 * Roles and permissions. The single source of truth.
 *
 * Two axes, and they are not the same thing:
 *
 *  - **Membership** is `user_roles`: which roles a person holds at all. Someone
 *    can be a restaurant owner who also orders food.
 *  - **The active role** is on the session: which of those roles they are
 *    acting as right now. It is chosen at sign-in and can be changed on
 *    accounts.foodbase.ng/choose.
 *
 * An admin's *permissions* come from `users.admin_role`, not from being an
 * admin: an owner can do everything, finance cannot manage users, support cannot
 * see revenue, and a viewer can only read.
 *
 * Pure data and pure functions: no database, no environment, so the matrix can
 * be tested exhaustively.
 */

export const PERMISSIONS = [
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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ADMIN_ROLES = ['owner', 'finance', 'support', 'viewer'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

/** Roles a person can hold. Mirrors the user_roles check constraint. */
export const ROLES = ['customer', 'business_owner', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  customer: 'Customer',
  business_owner: 'Restaurant owner',
  admin: 'Platform admin',
};

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  owner: 'Owner',
  finance: 'Finance',
  support: 'Support',
  viewer: 'Viewer',
};

export const ADMIN_ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  owner: 'Everything, including staff, settings and audit.',
  finance: 'Money: revenue, withdrawals, refunds and the SMS wallet.',
  support: 'Businesses, transactions and refunds, read only for money.',
  viewer: 'Read-only access to the platform.',
};

/**
 * The matrix. An admin with `admin_role = null` gets nothing from here; the
 * caller treats a missing admin_role as the least privileged viewer at most.
 */
export const ADMIN_ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]> = {
  owner: PERMISSIONS,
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

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === 'string' && (ADMIN_ROLES as readonly string[]).includes(value);
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Every permission an admin role holds. Unknown roles hold none. */
export function permissionsForAdminRole(adminRole: string | null | undefined): readonly Permission[] {
  if (!isAdminRole(adminRole)) return [];
  return ADMIN_ROLE_PERMISSIONS[adminRole];
}

/**
 * The check every guarded route calls.
 *
 * A business owner or a customer holds no admin permissions: their access is
 * decided by ownership of the row they are reading, not by this matrix.
 */
export function can(
  adminRole: string | null | undefined,
  permission: Permission,
): boolean {
  return permissionsForAdminRole(adminRole).includes(permission);
}

/** The permissions a session's active role implies, for the UI to hide links. */
export function permissionsForSession(input: {
  roles: readonly string[];
  activeRole: string;
  adminRole: string | null;
}): readonly Permission[] {
  if (input.activeRole !== 'admin' || !input.roles.includes('admin')) return [];
  return permissionsForAdminRole(input.adminRole);
}
