import { createFileRoute, redirect } from '@tanstack/react-router'
import { getHomePath } from '@/lib/route-guards'

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    const { token, permissions } = context.store.getState().auth
    throw redirect({ to: token ? getHomePath(permissions) : '/login', replace: true })
  },
})
