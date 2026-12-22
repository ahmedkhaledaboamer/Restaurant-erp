import { createFileRoute } from '@tanstack/react-router'
import { CategoriesPage } from '@/features/menu-management/components/categories-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/menu-management/categories')({
  beforeLoad: requirePermission('menu.view'),
  component: CategoriesPage,
})
