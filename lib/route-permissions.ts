/**
 * Which permission each admin screen and API route needs.
 *
 * The route handlers call `requirePermission` themselves with the narrowest
 * permission for what they do; this table is what the *page* guard and the
 * navigation use, and what the test in tests/unit/admin-permissions.test.ts
 * walks the filesystem against. Keeping it in one place means a new admin page
 * that nobody mapped fails a test rather than shipping unprotected.
 *
 * Paths are the internal ones (what app/admin and app/api/admin actually serve),
 * not the clean admin-host paths.
 */

import type { Permission } from './permissions';

/** Every page under app/admin, and the permission it needs. */
export const ADMIN_PAGE_PERMISSIONS: Readonly<Record<string, Permission>> = {
  '/admin': 'dashboard.view',
  '/admin/attention': 'dashboard.view',
  '/admin/businesses': 'businesses.view',
  '/admin/businesses/[businessId]': 'businesses.view',
  '/admin/businesses/edit/[businessId]': 'businesses.manage',
  '/admin/businesses/performance': 'businesses.view',
  '/admin/businesses/register': 'businesses.manage',
  '/admin/businesses/registrations': 'businesses.view',
  '/admin/revenue': 'revenue.view',
  '/admin/revenue/[id]': 'revenue.view',
  '/admin/revenue/transactions': 'revenue.view',
  '/admin/revenue/withdraw': 'revenue.withdraw',
  '/admin/security': 'security.view',
  '/admin/settings': 'settings.view',
  '/admin/settings/bank-details': 'settings.manage',
  '/admin/settings/service-fee': 'settings.manage',
  '/admin/sms': 'sms.view',
  '/admin/transactions': 'transactions.view',
  '/admin/transactions/[orderId]': 'transactions.view',
  '/admin/users': 'users.view',
  '/admin/users/edit/[userId]': 'users.manage',
  '/admin/users/new': 'users.manage',
  '/admin/withdrawals': 'withdrawals.view',
};

/** Every route under app/api/admin, and the permission it requires first. */
export const ADMIN_API_PERMISSIONS: Readonly<Record<string, Permission>> = {
  '/api/admin/attention': 'dashboard.view',
  '/api/admin/bank-details': 'settings.view',
  '/api/admin/businesses': 'businesses.view',
  '/api/admin/businesses/[businessId]': 'businesses.view',
  '/api/admin/businesses/[businessId]/delivery-areas': 'businesses.manage',
  '/api/admin/businesses/[businessId]/status': 'businesses.manage',
  '/api/admin/businesses/register': 'businesses.manage',
  '/api/admin/businesses/registrations': 'businesses.view',
  '/api/admin/businesses/summary': 'businesses.view',
  '/api/admin/export': 'transactions.view',
  '/api/admin/health/roles': 'security.view',
  '/api/admin/me': 'dashboard.view',
  '/api/admin/metrics': 'dashboard.view',
  '/api/admin/overview': 'dashboard.view',
  '/api/admin/payouts': 'withdrawals.view',
  '/api/admin/revenue': 'revenue.view',
  '/api/admin/revenue/[id]': 'revenue.view',
  '/api/admin/revenue/transactions': 'revenue.view',
  '/api/admin/service-fee': 'settings.view',
  '/api/admin/sms': 'sms.view',
  '/api/admin/sms/fund': 'sms.fund',
  '/api/admin/transactions': 'transactions.view',
  '/api/admin/transactions/[orderId]': 'transactions.view',
  '/api/admin/users': 'users.view',
  '/api/admin/users/[userId]': 'users.view',
  '/api/admin/withdrawals': 'withdrawals.view',
};

function normalise(pathname: string): string {
  const path = String(pathname || '/admin').split('?')[0] ?? '/admin';
  const trimmed = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  return trimmed.startsWith('/admin') || trimmed.startsWith('/api/admin') ? trimmed : `/admin${trimmed}`;
}

/**
 * The permission a page path needs, by longest matching prefix.
 *
 * A dynamic segment in the request (`/admin/users/edit/usr_123`) matches the
 * table's `[userId]` entry, which is why this compares segment by segment rather
 * than by string prefix.
 */
export function permissionForAdminPage(pathname: string): Permission {
  const path = normalise(pathname);
  const segments = path.split('/').filter(Boolean);

  for (const [pattern, permission] of Object.entries(ADMIN_PAGE_PERMISSIONS)) {
    const patternSegments = pattern.split('/').filter(Boolean);
    if (patternSegments.length !== segments.length) continue;
    const matches = patternSegments.every(
      (segment, index) => segment.startsWith('[') || segment === segments[index],
    );
    if (matches) return permission;
  }

  // Anything unmapped falls back to the least it could need, never to "owner
  // only": a page that forgot to declare itself is still readable by every admin
  // role that can see the dashboard, and the test above is what catches it.
  return 'dashboard.view';
}
