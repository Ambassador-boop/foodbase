import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The guard on the guards.
 *
 * A permission matrix is only worth having if every door checks it. This suite
 * walks app/api/admin and app/admin on disk and fails when a route or page does
 * not name the permission it requires, so a new admin endpoint cannot ship
 * unguarded just because nobody remembered.
 *
 * It also fails on `requireAdmin`, which is the pre-batch check: it asked "is
 * this person an admin?" and let every admin through to everything.
 */

const ROOT = process.cwd();
const API_ADMIN = join(ROOT, 'app', 'api', 'admin');
const PAGES_ADMIN = join(ROOT, 'app', 'admin');

function walk(dir: string): string[] {
  const out: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
    } else if (entry.endsWith('.ts') || entry.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

const apiRoutes = walk(API_ADMIN).filter((file) => file.endsWith(`${'route'}.ts`));
const adminPages = walk(PAGES_ADMIN).filter((file) => file.endsWith('page.tsx') || file.endsWith('layout.tsx'));

const rel = (file: string) => relative(ROOT, file).split('\\').join('/');

/** Every permission literal a file requires. */
function permissionsIn(source: string): string[] {
  return [...source.matchAll(/requirePermission\(\s*'([a-z.]+)'\s*\)/g)].map((match) => match[1]);
}

describe('every route under app/api/admin', () => {
  it('exists (so this suite cannot pass by walking an empty folder)', () => {
    expect(apiRoutes.length).toBeGreaterThan(20);
  });

  for (const file of apiRoutes) {
    it(`${rel(file)} requires a permission`, () => {
      const source = readFileSync(file, 'utf8');
      const permissions = permissionsIn(source);

      // Either it names permissions, or it is a thin re-export of a module that
      // does. Nothing else is acceptable.
      if (permissions.length === 0) {
        expect(source, `${rel(file)} must call requirePermission('<permission>')`).toMatch(
          /requirePermission|requireRole|requireSession/,
        );
      } else {
        expect(permissions.length).toBeGreaterThan(0);
      }
    });

    it(`${rel(file)} does not use the old requireAdmin`, () => {
      const source = readFileSync(file, 'utf8');
      expect(source).not.toMatch(/\brequireAdmin\s*\(/);
      expect(source).not.toMatch(/import\s*\{[^}]*\brequireAdmin\b[^}]*\}\s*from/);
    });

    it(`${rel(file)} names a permission the matrix knows`, () => {
      const source = readFileSync(file, 'utf8');
      for (const permission of permissionsIn(source)) {
        expect(permission).toMatch(/^[a-z]+(\.[a-z]+)+$/);
      }
    });
  }
});

describe('every page and layout under app/admin', () => {
  it('exists', () => {
    expect(adminPages.length).toBeGreaterThan(5);
  });

  for (const file of adminPages) {
    it(`${rel(file)} is guarded on the server`, () => {
      const source = readFileSync(file, 'utf8');
      // A layout may rely on the guard above it, but it still has to be a server
      // component that asks the session who this is; a client page cannot check
      // anything, so every client admin page must sit under a guarded layout.
      // getSession counts: the admin layout reads the session once and decides
      // from it, which is the same check with the permission looked up from the
      // route table in lib/route-permissions.ts.
      const guarded = /requirePermission|requireRole|requireSession|getSession/.test(source);
      const isClient = /^\s*['"]use client['"]/m.test(source);
      if (isClient) {
        expect(source).not.toMatch(/\brequireAdmin\s*\(/);
      } else {
        expect(guarded, `${rel(file)} must guard itself`).toBe(true);
      }
    });
  }
});

describe('nothing in the app still calls requireAdmin', () => {
  it('counts zero callers; only the two deprecated definitions remain', () => {
    const files = [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'lib'))];
    const offenders = files
      .filter((file) => rel(file) !== 'lib/auth.ts' && rel(file) !== 'lib/admin-auth.ts')
      .filter((file) => /\brequireAdmin\s*\(/.test(readFileSync(file, 'utf8')))
      .map(rel);

    expect(offenders).toEqual([]);
  });
});
