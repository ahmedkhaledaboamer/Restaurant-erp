import { createFileRoute } from '@tanstack/react-router'
import { AccountLayout } from '@/features/customer-account/components/account-layout'

interface AccountSearch {
  /** Where to go after signing in (e.g. back to checkout) */
  redirect?: string
}

/** Signed-out visitors see the phone + OTP sign-in in place of any account page. */
export const Route = createFileRoute('/_shop/account')({
  validateSearch: (search: Record<string, unknown>): AccountSearch => ({
    // Only same-app paths: never an external URL
    redirect:
      typeof search.redirect === 'string' && /^\/(?!\/)/.test(search.redirect)
        ? search.redirect
        : undefined,
  }),
  component: AccountLayout,
})
