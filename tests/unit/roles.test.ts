import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Role writes: both tables in one transaction, an audit row, and the refusal to
 * remove the last role.
 *
 * The database is replaced completely. `sql` is a stub that records every tagged
 * template and every batch handed to `sql.transaction`, so the assertions are
 * about the statements the module asks for, not about Postgres. Nothing in this
 * file opens a connection.
 */

const db = vi.hoisted(() => {
  const state = {
    /** The role in users.role for the user under test. */
    currentRole: 'customer' as string | null,
    /** The roles the user holds in user_roles. */
    held: [] as string[],
    /** Every statement built with a tagged template, in order. */
    statements: [] as { text: string; values: unknown[] }[],
    /** Every batch passed to sql.transaction. */
    transactions: [] as { text: string; values: unknown[] }[][],
    audit: [] as { action: string; targetId?: string | null; metadata?: Record<string, unknown> }[],
  };

  function tag(strings: TemplateStringsArray, ...values: unknown[]) {
    const text = strings.join('?').replace(/\s+/g, ' ').trim();
    // The one read the module makes: the roles the person currently holds.
    if (/SELECT role::text AS role FROM user_roles/i.test(text)) {
      return Promise.resolve(state.held.map((role) => ({ role })));
    }
    const statement = { text, values };
    state.statements.push(statement);
    return statement;
  }

  const sql = Object.assign(tag, {
    query: vi.fn(async () => []),
    transaction: vi.fn(async (batch: { text: string; values: unknown[] }[]) => {
      state.transactions.push(batch);
      return batch.map(() => []);
    }),
  });

  return { state, sql };
});

vi.mock('@/lib/db', () => ({
  sql: db.sql,
  query: vi.fn(async () => []),
  getOne: vi.fn(async () => (db.state.currentRole === null ? null : { role: db.state.currentRole })),
  rowsOf: (raw: unknown) => (Array.isArray(raw) ? raw : []),
}));

vi.mock('@/lib/audit', () => ({
  recordAudit: vi.fn(async (input: { action: string; targetId?: string | null; metadata?: Record<string, unknown> }) => {
    db.state.audit.push(input);
  }),
}));

// The membership read inside revokeRole goes through the tagged template.
beforeEach(() => {
  db.state.currentRole = 'customer';
  db.state.held = ['customer'];
  db.state.statements = [];
  db.state.transactions = [];
  db.state.audit = [];
  db.sql.query.mockClear();
  db.sql.transaction.mockClear();
});

async function roles() {
  return import('@/lib/roles');
}

describe('grantRole', () => {
  it('writes user_roles and users.role in one transaction', async () => {
    const { grantRole } = await roles();
    const result = await grantRole('usr_1', 'business_owner', { source: 'test' });

    expect(result).toMatchObject({ ok: true, role: 'business_owner', previous: 'customer' });
    expect(db.state.transactions).toHaveLength(1);

    const batch = db.state.transactions[0]!;
    expect(batch).toHaveLength(2);
    expect(batch[0]!.text).toContain('INSERT INTO user_roles');
    expect(batch[0]!.values).toEqual(['usr_1', 'business_owner']);
    expect(batch[1]!.text).toContain('UPDATE users');
    expect(batch[1]!.text).toContain('NOT EXISTS');
  });

  it('records an audit row naming the change', async () => {
    const { grantRole } = await roles();
    await grantRole('usr_1', 'admin', { actorUserId: 'usr_owner', actorRole: 'admin', source: 'admin_users' });

    expect(db.state.audit).toHaveLength(1);
    expect(db.state.audit[0]).toMatchObject({
      action: 'auth.role_changed',
      targetId: 'usr_1',
      metadata: { change: 'granted', role: 'admin', from: 'customer', source: 'admin_users' },
    });
  });

  it('refuses a role the product does not have', async () => {
    const { grantRole } = await roles();
    const result = await grantRole('usr_1', 'staff' as never);
    expect(result).toMatchObject({ ok: false, code: 'UNKNOWN_ROLE' });
    expect(db.state.transactions).toHaveLength(0);
  });

  it('refuses a user that does not exist', async () => {
    db.state.currentRole = null;
    const { grantRole } = await roles();
    expect(await grantRole('usr_missing', 'customer')).toMatchObject({ ok: false });
    expect(db.state.transactions).toHaveLength(0);
  });
});

describe('revokeRole', () => {
  it('deletes the membership and repoints users.role in one transaction', async () => {
    db.state.currentRole = 'business_owner';
    db.state.held = ['business_owner', 'customer'];

    const { revokeRole } = await roles();
    const result = await revokeRole('usr_1', 'business_owner');

    expect(result).toMatchObject({ ok: true, role: 'business_owner', previous: 'business_owner' });
    expect(db.state.transactions).toHaveLength(1);
    const batch = db.state.transactions[0]!;
    expect(batch[0]!.text).toContain('DELETE FROM user_roles');
    expect(batch[1]!.text).toContain('UPDATE users');
    // The repoint only moves users.role when it names the role being removed.
    expect(batch[1]!.text).toContain('u.role =');
    expect(db.state.audit[0]?.metadata).toMatchObject({ change: 'revoked' });
  });

  it('refuses to remove the only role an account holds', async () => {
    db.state.held = ['customer'];
    const { revokeRole } = await roles();
    const result = await revokeRole('usr_1', 'customer');

    expect(result).toMatchObject({ ok: false, code: 'LAST_ROLE' });
    expect(db.state.transactions).toHaveLength(0);
    expect(db.state.audit).toHaveLength(0);
  });
});

describe('setPrimaryRole', () => {
  it('sets users.role unconditionally and keeps the membership', async () => {
    const { setPrimaryRole } = await roles();
    await setPrimaryRole('usr_1', 'admin', { source: 'admin.users.update' });

    const batch = db.state.transactions[0]!;
    expect(batch[0]!.text).toContain('INSERT INTO user_roles');
    expect(batch[1]!.text).toContain('UPDATE users SET role =');
    expect(batch[1]!.text).not.toContain('NOT EXISTS');
  });

  it('does not audit a change that changes nothing', async () => {
    db.state.currentRole = 'customer';
    const { setPrimaryRole } = await roles();
    const result = await setPrimaryRole('usr_1', 'customer');
    expect(result).toMatchObject({ ok: true, changed: false });
    expect(db.state.audit).toHaveLength(0);
  });
});

describe('the consistency check', () => {
  it('is identical in the code and in db/checks/roles_consistent.sql', async () => {
    // Two copies of one query: the route imports the constant, the owner pastes
    // the file into psql. This is what stops them drifting.
    const { ROLES_CONSISTENT_SQL } = await roles();
    const file = readFileSync(join(process.cwd(), 'db/checks/roles_consistent.sql'), 'utf8');
    expect(file.trim()).toBe(ROLES_CONSISTENT_SQL.trim());
  });

  it('asks both questions the brief names, and only reads', async () => {
    const { ROLES_CONSISTENT_SQL } = await roles();
    const sql = ROLES_CONSISTENT_SQL.toLowerCase();
    expect(sql).toContain('users_role <> all (user_roles)');
    expect(sql).toContain('cardinality(user_roles) = 1');
    expect(sql).toContain('cardinality(user_roles) = 0');
    // Read only: no statement that changes anything.
    expect(sql).not.toMatch(/\b(insert|update|delete|alter|drop|truncate)\b/);
  });
});
