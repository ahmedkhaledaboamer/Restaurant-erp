import { createFileRoute, redirect } from '@tanstack/react-router'
import { AppLayout } from '@/components/layout/app-layout'

/** Authenticated shell. Unauthenticated → /login, locked → /lock (both keep ?redirect). */
export const Route = createFileRoute('/_app')({
  beforeLoad: ({ context, location }) => {
    const { token, locked } = context.store.getState().auth
    if (!token) throw redirect({ to: '/login', search: { redirect: location.href } })
    if (locked) throw redirect({ to: '/lock', search: { redirect: location.href } })
  },
  component: AppLayout,
})
