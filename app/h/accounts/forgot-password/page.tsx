import type { Metadata } from 'next';
import { PasswordResetFlow } from '@/components/auth/password-reset-flow';

export const metadata: Metadata = {
  title: 'Reset your password',
  robots: { index: false, follow: false, nocache: true },
};

export default function ForgotPasswordPage() {
  return <PasswordResetFlow />;
}
