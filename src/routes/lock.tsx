import { createFileRoute, redirect } from '@tanstack/react-router'
import { LockScreen } from '@/features/auth/components/lock-screen'
import { getHomePath } from '@/lib/route-guards'
import { authSearchSchema } from '@/features/auth/schemas/auth.schema'

export const Route = createFileRoute('/lock')({
  validateSearch: authSearchSchema,
  beforeLoad: ({ context }) => {
    const { token, locked, permissions } = context.store.getState().auth
    if (!token) throw redirect({ to: '/login', replace: true })
    if (!locked) throw redirect({ to: getHomePath(permissions), replace: true })
  },
  component: function LockRoute() {
    const { redirect } = Route.useSearch()
    return <LockScreen redirect={redirect} />
  },
})
