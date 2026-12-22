import { createFileRoute, redirect } from '@tanstack/react-router'
import { hasPermission } from '@/hooks/use-permission'

export const Route = createFileRoute('/_app/settings/')({
  beforeLoad: ({ context }) => {
    const { permissions } = context.store.getState().auth
    throw redirect({
      to: hasPermission(permissions, 'settings.view')
        ? '/settings/profile'
        : '/settings/preferences',
      replace: true,
    })
  },
})
