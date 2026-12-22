import { createFileRoute, redirect } from '@tanstack/react-router'
import { PinLoginPage } from '@/features/auth/components/pin-login-page'
import { getHomePath } from '@/lib/route-guards'
import { authSearchSchema } from '@/features/auth/schemas/auth.schema'

export const Route = createFileRoute('/pin')({
  validateSearch: authSearchSchema,
  beforeLoad: ({ context }) => {
    const { token, locked, permissions } = context.store.getState().auth
    if (token && !locked) throw redirect({ to: getHomePath(permissions), replace: true })
  },
  component: function PinRoute() {
    const { redirect } = Route.useSearch()
    return <PinLoginPage redirect={redirect} />
  },
})
