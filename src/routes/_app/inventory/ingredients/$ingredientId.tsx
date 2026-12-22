import { createFileRoute } from '@tanstack/react-router'
import { validateTableSearch } from '@/components/shared/data-table'
import { IngredientPage } from '@/features/inventory/components/ingredient-page'
import { requirePermission } from '@/lib/route-guards'

export const Route = createFileRoute('/_app/inventory/ingredients/$ingredientId')({
  validateSearch: validateTableSearch,
  beforeLoad: requirePermission('inventory.view'),
  component: IngredientPage,
})
