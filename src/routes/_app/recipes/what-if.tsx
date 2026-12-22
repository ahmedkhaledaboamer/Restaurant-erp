import { createFileRoute } from '@tanstack/react-router'
import { WhatIfPage } from '@/features/recipes/components/what-if-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/recipes/what-if')({
  beforeLoad: requirePermission('menu.view'),
  component: WhatIfPage,
})
