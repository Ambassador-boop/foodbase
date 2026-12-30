/**
 * Password hashing and the password policy.
 *
 * bcrypt cost 12 for anything new. Existing accounts were hashed at cost 10, so
 * sign-in rehashes on the way through: the person types their password once and
 * their stored hash is upgraded without them knowing. Cost 12 is roughly four
 * times the work of cost 10, which is the point.
 *
 * The policy is length plus a short list of the passwords that appear at the top
 * of every breach dump. It is deliberately not a rule salad: 10 characters and
 * not obviously guessable beats "one capital, one symbol, one number", which
 * produces `Password1!` and nothing else.
 */

import bcrypt from 'bcryptjs';

export const BCRYPT_COST = 12;
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

/**
 * The short list. Lowercased, compared exactly: `Password123` is not on it, but
 * it is also not what this list is for. Length carries the policy.
 */
export const COMMON_PASSWORDS: readonly string[] = [
  '1234567890',
  '12345678910',
  'password12',
  'password123',
  'password1234',
  'passw0rd123',
  'qwertyuiop',
  'qwerty12345',
  'iloveyou12',
  'letmein123',
  'welcome123',
  'admin12345',
  'administrator',
  'foodbase12',
  'foodbase123',
  'foodbase2024',
  'foodbase2025',
  'foodbase2026',
  'nigeria123',
  'lagos12345',
  'abcd123456',
  'aaaaaaaaaa',
  '1111111111',
  '0000000000',
  'trustno1!!',
  'sunshine12',
  'princess12',
  'football12',
  'baseball12',
  'superman12',
  'starwars12',
  'whatever12',
  'michelle12',
  'jennifer12',
  'computer12',
  'chocolate1',
  'butterfly1',
  'blessing12',
  'blessing123',
  'restaurant',
];

export type PasswordCheck = { ok: true } | { ok: false; message: string };

/**
 * The policy, as one function so the API, the forms and the tests agree.
 *
 * Messages are written for the person typing, and never repeat the password.
 */
export function validatePassword(password: string): PasswordCheck {
  const value = String(password ?? '');
  if (value.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, message: `Use at least ${PASSWORD_MIN_LENGTH} characters.` };
  }
  if (value.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, message: `Use ${PASSWORD_MAX_LENGTH} characters or fewer.` };
  }
  if (COMMON_PASSWORDS.includes(value.toLowerCase())) {
    return { ok: false, message: 'That password is too common. Choose another.' };
  }
  return { ok: true };
}

/** bcrypt at cost 12. */
export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(BCRYPT_COST);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

/** The cost a stored hash was produced with, or 0 when it cannot be read. */
export function hashCost(hash: string): number {
  try {
    return bcrypt.getRounds(hash);
  } catch {
    return 0;
  }
}

/** True when the stored hash is below today's cost and should be replaced. */
export function needsRehash(hash: string): boolean {
  const cost = hashCost(hash);
  return cost === 0 || cost < BCRYPT_COST;
}

/**
 * Verify a password and, when the stored hash is out of date, produce the
 * replacement. The caller writes the new hash; nothing here touches the
 * database.
 */
export async function verifyAndMaybeRehash(input: {
  password: string;
  hash: string;
}): Promise<{ ok: boolean; rehashed: string | null }> {
  const ok = await verifyPassword(input.password, input.hash);
  if (!ok) return { ok: false, rehashed: null };
  if (!needsRehash(input.hash)) return { ok: true, rehashed: null };
  return { ok: true, rehashed: await hashPassword(input.password) };
}
