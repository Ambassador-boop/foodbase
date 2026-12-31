import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The set-password invite and the two ways the reset route accepts a secret.
 *
 * The brief's rules, checked here: the token is stored only as a hash, it is
 * valid for 48 hours, and the row is the existing reset row (same table, same
 * single-use flag) rather than a new one.
 *
 * Pure functions only. The route itself is checked by reading its source: a
 * route handler needs a request object and a database, and the properties worth
 * asserting here are about what the code does with the secret.
 */

const env = vi.hoisted(() => ({ inserted: [] as { text: string; values: unknown[] }[] }));

vi.mock('@/lib/db', () => ({
  query: vi.fn(async (text: string, values: unknown[] = []) => {
    env.inserted.push({ text, values });
    return [];
  }),
  sql: Object.assign(vi.fn(), { query: vi.fn(), transaction: vi.fn() }),
  getOne: vi.fn(),
  rowsOf: (raw: unknown) => (Array.isArray(raw) ? raw : []),
}));

vi.mock('@/lib/email', () => ({
  sendSetPasswordEmail: vi.fn(async () => true),
}));

describe('the token', () => {
  it('is long, random and different every time', async () => {
    const { generateSetPasswordToken } = await import('@/lib/auth/set-password');
    const a = generateSetPasswordToken();
    const b = generateSetPasswordToken();
    expect(a).not.toBe(b);
    // 32 random bytes in base64url: 43 characters, no padding.
    expect(a).toHaveLength(43);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('is stored only as a SHA-256 hash, and the hash is not the token', async () => {
    const { generateSetPasswordToken, hashSetPasswordToken } = await import('@/lib/auth/set-password');
    const token = generateSetPasswordToken();
    const hash = hashSetPasswordToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    // Stable, so a comparison later can succeed.
    expect(hashSetPasswordToken(token)).toBe(hash);
    expect(hashSetPasswordToken(`${token}x`)).not.toBe(hash);
  });
});

describe('the invite row', () => {
  it('reuses password_reset_otps, writes no code, and expires in 48 hours', async () => {
    env.inserted = [];
    const { createSetPasswordInvite, hashSetPasswordToken, SET_PASSWORD_TOKEN_HOURS } = await import(
      '@/lib/auth/set-password'
    );

    const before = Date.now();
    const invite = await createSetPasswordInvite({ userId: 'usr_1', email: 'ada@example.com', firstName: 'Ada' });

    expect(SET_PASSWORD_TOKEN_HOURS).toBe(48);
    expect(env.inserted).toHaveLength(1);
    const [insert] = env.inserted;
    expect(insert!.text).toContain('INSERT INTO password_reset_otps');
    // No code: the column is written as NULL.
    expect(insert!.text).toContain('NULL');
    // The stored value is the hash, never the token.
    expect(insert!.values).toContain(hashSetPasswordToken(invite.token));
    expect(insert!.values).not.toContain(invite.token);

    const expires = new Date(insert!.values[4] as string).getTime();
    const hours = (expires - before) / (60 * 60 * 1000);
    expect(hours).toBeGreaterThan(47.9);
    expect(hours).toBeLessThan(48.1);
  });

  it('puts the token in the link and nothing else in the row', async () => {
    const { setPasswordLink } = await import('@/lib/auth/set-password');
    const link = setPasswordLink('setpw_1', 'tok_abc');
    const url = new URL(link);
    expect(url.pathname).toBe('/reset-password');
    expect(url.searchParams.get('otpId')).toBe('setpw_1');
    expect(url.searchParams.get('token')).toBe('tok_abc');
  });
});

describe('the reset route', () => {
  const source = readFileSync(
    join(process.cwd(), 'app/api/auth/reset-password/route.ts'),
    'utf8',
  );

  it('compares a token against the stored hash, never against the token', () => {
    expect(source).toContain('hashSetPasswordToken(token)');
    expect(source).toContain('hashesMatch');
    // The plaintext code comparison stays for code rows only.
    expect(source).toContain('otpRecord.otp_code !== otp');
  });

  it('accepts either a code or a token, and requires one of them', () => {
    expect(source).toContain('.refine(');
    expect(source).toContain('value.otp');
    expect(source).toContain('value.token');
  });
});
