import { redirect } from 'next/navigation'
import { accountsHref } from '@/lib/links'

/** accounts.foodbase.ng on its own goes straight to the form. */
export default function AccountsIndex() {
  redirect(accountsHref('/sign-in'))
}
