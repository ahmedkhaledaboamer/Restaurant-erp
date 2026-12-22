import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ComboOption } from '@/components/back-office/combobox'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { INGREDIENT_CATEGORIES, type IngredientLite } from '../schemas/inventory.schema'
import { useInventoryLookups } from './use-inventory'

/** Stores, ingredients and suppliers as select/combobox options, plus name lookups. */
export function useInventoryOptions(enabled = true) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const lookups = useInventoryLookups(enabled)
  const data = lookups.data

  return useMemo(() => {
    const ingredients = new Map((data?.ingredients ?? []).map((i) => [i.id, i]))
    const stores = (data?.stores ?? []).filter((s) => s.isActive)
    const storeName = (id: string | null | undefined) =>
      f.localized(data?.stores.find((s) => s.id === id)) || '—'
    const supplierName = (id: string | null | undefined) =>
      f.localized(data?.suppliers.find((s) => s.id === id)) || '—'
    const categoryLabel = (c: string) => t(`bo.inventory.categories.${c}`)

    const ingredientOption = (i: IngredientLite): ComboOption => ({
      value: i.id,
      label: f.localized(i),
      hint: `${i.sku} · ${f.unit(i.baseUnit)}`,
      group: categoryLabel(i.category),
      keywords: [i.nameEn, i.nameAr, i.sku],
    })

    return {
      isPending: lookups.isPending,
      isError: lookups.isError,
      data,
      stores,
      storeName,
      supplierName,
      categoryLabel,
      ingredient: (id: string | null | undefined) => (id ? ingredients.get(id) : undefined),
      storeOptions: stores.map((s) => ({ value: s.id, label: f.localized(s) })),
      supplierOptions: (data?.suppliers ?? [])
        .filter((s) => s.isActive)
        .map((s) => ({ value: s.id, label: f.localized(s) })),
      ingredientOptions: (data?.ingredients ?? [])
        .filter((i) => i.isActive)
        .sort((a, b) => a.category.localeCompare(b.category))
        .map(ingredientOption),
      categoryOptions: INGREDIENT_CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) })),
    }
  }, [t, f, data, lookups.isPending, lookups.isError])
}

export type InventoryOptions = ReturnType<typeof useInventoryOptions>
