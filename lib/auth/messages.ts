/**
 * The sentences the sign-in and sign-up screens show.
 *
 * They live here so the API and the pages cannot drift: the same string is used
 * in the JSON error and in the test that checks the message.
 */

/** "Too many attempts. Try again in N minutes." with at least one minute. */
export function signInRateLimitMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

/** The one credential failure message, whatever the reason. */
export const WRONG_CREDENTIALS_MESSAGE = 'Email or password is incorrect.';

/** What Google sign-in says when the email belongs to a password account. */
export const GOOGLE_PASSWORD_ACCOUNT_MESSAGE = 'That account signs in with a password.';

/** Error codes the sign-in page understands in `?error=`. */
export const SIGN_IN_ERROR_MESSAGES: Record<string, string> = {
  google_password_account: GOOGLE_PASSWORD_ACCOUNT_MESSAGE,
  google_unverified: 'That Google account has no verified email address.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: 'Google sign-in did not complete. Try again.',
  google_unavailable: 'Google sign-in is not available right now.',
};
