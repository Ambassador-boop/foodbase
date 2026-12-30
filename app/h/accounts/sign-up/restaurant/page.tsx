import type { Metadata } from 'next';
import { RegistrationForm } from '@/components/registration/registration-form';
import { EditorialFontScope } from '@/lib/editorial-fonts';

export const metadata: Metadata = {
  title: 'Register your restaurant',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * accounts.foodbase.ng/sign-up/restaurant
 *
 * The restaurant registration form, moved here without a redesign and with its
 * behaviour and API unchanged: it still posts to
 * /api/auth/register-restaurant and still signs the owner in on success. A later
 * batch redesigns it; this one only changes the address.
 *
 * The form brings its own page frame (utility bar, editorial fonts), so this
 * route renders it directly rather than inside the accounts column.
 */
export default function RestaurantSignUpPage() {
  return (
    <EditorialFontScope>
      <RegistrationForm />
    </EditorialFontScope>
  );
}
