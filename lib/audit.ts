/**
 * The audit trail.
 *
 * One row per thing that matters: who did it, as which role, what it was, what
 * it was done to, and when. Application code only ever inserts; there is no
 * update or delete path anywhere in this codebase.
 *
 * Two rules enforced here rather than trusted to callers:
 *
 *  - **Never store a secret.** Metadata keys that look like a password, PIN,
 *    token, one-time code, CVV or full card number are replaced with
 *    `[redacted]`, and bank or card numbers are reduced to their last four
 *    digits. This runs on the way in, so a careless caller cannot leak one.
 *  - **Never break the action.** A failure to write the audit row is logged and
 *    swallowed: an audit outage must not stop a withdrawal from being approved,
 *    and a request must not fail because the log did.
 */

import { query } from './db';
import { generateId } from './utils-extended';

/** The actions this batch writes. Kept as a union so a typo is a type error. */
export const AUDIT_ACTIONS = [
  'auth.sign_in',
  'auth.sign_in_failed',
  'auth.sign_out',
  'auth.sign_out_all',
  'auth.legacy_session_created',
  'auth.password_changed',
  'auth.password_reset',
  'auth.role_changed',
  'auth.admin_role_changed',
  'auth.active_role_changed',
  'auth.google_sign_in',
  'auth.google_sign_up',
  'auth.google_refused',
  'bank_details.changed',
  'withdrawal.requested',
  'withdrawal.approved',
  'service_fee.changed',
  'sms.funded',
  'pin.authorized',
  'admin.user_created',
  'admin.user_invited',
  'admin.user_updated',
  'admin.user_deleted',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const REDACTED = '[redacted]';

/** Keys whose value is never written, whatever it contains. */
const SECRET_KEY = /pass(word|phrase|code)?|pin\b|token|secret|authorization|cookie|otp|one.?time|cvv|cvc|card.?number|security.?code/i;
/** Keys whose value is written as the last four digits only. */
const PAN_KEY = /account.?number|acct|iban|pan|bank.?account|recipient.?code|card/i;

/**
 * Metadata, made safe.
 *
 * Nested objects and arrays are walked. A key that matches the secret pattern
 * loses its value entirely; a key that matches the account pattern keeps its
 * last four characters. Numbers are stringified first so `1234567890` cannot
 * slip through as a number.
 */
export function redactMetadata(metadata: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!metadata || typeof metadata !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SECRET_KEY.test(key)) {
      out[key] = REDACTED;
      continue;
    }
    if (PAN_KEY.test(key)) {
      out[key] = maskTail(value);
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = redactMetadata(value as Record<string, unknown>);
      continue;
    }
    if (Array.isArray(value)) {
      out[key] = value.map((item) =>
        item && typeof item === 'object' ? redactMetadata(item as Record<string, unknown>) : item,
      );
      continue;
    }
    out[key] = value;
  }
  return out;
}

/** `0123456789` -> `6789`. Short values are hidden completely. */
function maskTail(value: unknown): string {
  const text = String(value ?? '');
  if (text.length <= 4) return REDACTED;
  return text.slice(-4);
}

export interface AuditInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: AuditAction;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Write one row. Never throws.
 *
 * `void recordAudit(...)` is wrong: the promise is awaited by callers so the row
 * lands before the response, and this function already absorbs failures.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    const metadata = redactMetadata(input.metadata ?? null);
    await query(
      `INSERT INTO audit_log (id, actor_user_id, actor_role, action, target_type, target_id, metadata, ip, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
      [
        generateId('audit'),
        input.actorUserId ?? null,
        input.actorRole ?? null,
        input.action,
        input.targetType ?? null,
        input.targetId ?? null,
        JSON.stringify(metadata),
        input.ip ?? null,
        input.userAgent ? String(input.userAgent).slice(0, 400) : null,
      ],
    );
  } catch (error) {
    console.error(
      `[audit] could not record ${input.action}: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
}
