/**
 * The set-password link an admin's new staff member receives.
 *
 * An admin creating an account never chooses a password for that person: no
 * password is set at creation, and the person is emailed a link to choose their
 * own. This module is the link.
 *
 * It reuses the password reset table rather than inventing one: a row already
 * holds the user, the expiry and the single-use flag, and the reset route and
 * page already read it. Migration 0003 adds the two columns this needs
 * (`token_hash`, `purpose`) and makes `otp_code` nullable for rows like these.
 *
 * What is stored is the SHA-256 of the token, never the token. The link in the
 * email carries the token itself, and the row is spent by the same flag a reset
 * code uses: `is_verified = true` after one successful use.
 */

import { createHash, randomBytes } from 'node:crypto';
import { query } from '../db';
import { generateId } from '../utils-extended';
import { sendSetPasswordEmail } from '../email';
import { accountsUrl } from '../links';

/** How long the link in the email works for. */
export const SET_PASSWORD_TOKEN_HOURS = 48;

/** 32 random bytes, base64url: 43 characters, unguessable. */
export function generateSetPasswordToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256, hex. What `password_reset_otps.token_hash` stores. */
export function hashSetPasswordToken(token: string): string {
  return createHash('sha256').update(String(token)).digest('hex');
}

/** The link the email carries, on the accounts host. */
export function setPasswordLink(otpId: string, token: string): string {
  const url = new URL(accountsUrl('/reset-password'));
  url.searchParams.set('otpId', otpId);
  url.searchParams.set('token', token);
  return url.toString();
}

export interface CreateSetPasswordInviteInput {
  userId: string;
  email: string;
  firstName?: string | null;
}

export interface SetPasswordInvite {
  /** The row's id, which the page carries as `otpId`. */
  otpId: string;
  /** The raw token. Goes in the email only; never logged or stored. */
  token: string;
  expiresAt: Date;
  /** False when Brevo refused the send; the row is left in place either way. */
  sent: boolean;
}

/**
 * Create the row and send the email.
 *
 * The row is written before the send, so a Brevo failure still leaves an invite
 * that an admin can re-send; `sent: false` is what the route reports.
 */
export async function createSetPasswordInvite(
  input: CreateSetPasswordInviteInput,
): Promise<SetPasswordInvite> {
  const otpId = generateId('setpw');
  const token = generateSetPasswordToken();
  const expiresAt = new Date(Date.now() + SET_PASSWORD_TOKEN_HOURS * 60 * 60 * 1000);

  await query(
    `INSERT INTO password_reset_otps (id, user_id, email, otp_code, token_hash, purpose, expires_at)
     VALUES ($1, $2, $3, NULL, $4, 'set_password', $5)`,
    [otpId, input.userId, input.email, hashSetPasswordToken(token), expiresAt.toISOString()],
  );

  const sent = await sendSetPasswordEmail({
    to: input.email,
    name: input.firstName || input.email,
    link: setPasswordLink(otpId, token),
    hours: SET_PASSWORD_TOKEN_HOURS,
  });

  return { otpId, token, expiresAt, sent };
}
