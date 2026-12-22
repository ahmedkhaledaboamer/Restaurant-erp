import { createFileRoute, redirect } from '@tanstack/react-router'
import { LoginPage } from '@/features/auth/components/login-page'
import { authSearchSchema } from '@/features/auth/schemas/auth.schema'
import { getHomePath } from '@/lib/route-guards'

export const Route = createFileRoute('/login')({
  validateSearch: authSearchSchema,
  beforeLoad: ({ context }) => {
    const { token, locked, permissions } = context.store.getState().auth
    if (token && !locked) throw redirect({ to: getHomePath(permissions), replace: true })
  },
  component: function LoginRoute() {
    const { redirect } = Route.useSearch()
    return <LoginPage redirect={redirect} />
  },
})
