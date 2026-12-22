import type { ColumnDef } from '@tanstack/react-table'
import { AlertTriangle } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { type RowAction, RowActions } from '@/components/shared/data-table'
import { Badge } from '@/components/ui/badge'
import type { AdminCategory, AdminMenuItem } from '../schemas/menu-admin.schema'
import { AvailabilityBadge, CostPct, ItemThumb } from './item-badges'

export function useItemColumns({
  categories,
  threshold,
  getActions,
}: {
  categories: AdminCategory[]
  threshold: number
  getActions: (item: AdminMenuItem) => RowAction[]
}) {
  const { t } = useTranslation()
  const f = useBoFormat()

  return useMemo<ColumnDef<AdminMenuItem>[]>(() => {
    const categoryName = (id: string) => f.localized(categories.find((c) => c.id === id))
    const money = (
      key: 'price' | 'deliveryPrice' | 'foodCost' | 'margin',
    ): ColumnDef<AdminMenuItem> => ({
      id: key,
      accessorKey: key,
      header: t(`bo.menu.fields.${key}`),
      meta: { label: t(`bo.menu.fields.${key}`), align: 'end' },
      cell: ({ row }) => (
        <span className="num whitespace-nowrap">{f.money(row.original[key])}</span>
      ),
    })
    return [
      {
        id: 'image',
        enableSorting: false,
        header: () => <span className="sr-only">{t('bo.menu.fields.image')}</span>,
        meta: {
          label: t('bo.menu.fields.image'),
          headerClassName: 'w-14',
          exportValue: () => null,
        },
        cell: ({ row }) => <ItemThumb item={row.original} />,
      },
      {
        id: 'name',
        accessorFn: (i) => f.localized(i),
        header: t('bo.menu.fields.name'),
        enableHiding: false,
        meta: { label: t('bo.menu.fields.name'), headerClassName: 'min-w-52' },
        cell: ({ row }) => {
          const i = row.original
          return (
            <div className="min-w-0">
              <div className="truncate font-medium">{f.localized(i)}</div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="num">#{i.code}</span>
                {i.sizes.length > 0 && (
                  <span>{t('bo.menu.sizesCount', { count: i.sizes.length })}</span>
                )}
                {!i.hasRecipe && (
                  <span className="inline-flex items-center gap-1 text-warning">
                    <AlertTriangle className="size-3" />
                    {t('bo.menu.noRecipe')}
                  </span>
                )}
              </div>
            </div>
          )
        },
      },
      {
        id: 'category',
        accessorFn: (i) => categoryName(i.categoryId),
        header: t('bo.menu.fields.category'),
        meta: { label: t('bo.menu.fields.category'), filterId: 'category' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{categoryName(row.original.categoryId)}</span>
        ),
      },
      money('price'),
      money('deliveryPrice'),
      money('foodCost'),
      {
        id: 'costPct',
        accessorKey: 'costPct',
        header: t('bo.menu.fields.costPct'),
        meta: { label: t('bo.menu.fields.costPct'), align: 'end', filterId: 'costPct' },
        cell: ({ row }) => <CostPct value={row.original.costPct} threshold={threshold} />,
      },
      money('margin'),
      {
        id: 'availability',
        accessorFn: (i) =>
          !i.admin.isVisible
            ? t('bo.menu.availability.hidden')
            : i.isAvailable
              ? t('bo.menu.availability.available')
              : t('bo.menu.availability.soldOut'),
        enableSorting: false,
        header: t('bo.menu.fields.availability'),
        meta: { label: t('bo.menu.fields.availability'), filterId: 'availability' },
        cell: ({ row }) => <AvailabilityBadge item={row.original} />,
      },
      {
        id: 'tags',
        accessorFn: (i) => i.tags.map((tag) => t(`shop.tags.${tag}`)).join(', '),
        enableSorting: false,
        header: t('bo.menu.fields.tags'),
        meta: { label: t('bo.menu.fields.tags'), filterId: 'tags' },
        cell: ({ row }) => {
          const tags = row.original.tags
          if (!tags.length) return <span className="text-muted-foreground">—</span>
          return (
            <div className="flex flex-wrap gap-1">
              {tags.slice(0, 2).map((tag) => (
                <Badge key={tag} variant="outline">
                  {t(`shop.tags.${tag}`)}
                </Badge>
              ))}
              {tags.length > 2 && <Badge variant="muted">+{tags.length - 2}</Badge>}
            </div>
          )
        },
      },
      {
        id: 'station',
        accessorFn: (i) => t(`ops.station.${i.station}`),
        enableSorting: false,
        header: t('bo.menu.fields.station'),
        meta: { label: t('bo.menu.fields.station'), filterId: 'station' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {t(`ops.station.${row.original.station}`)}
          </span>
        ),
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">{t('table.rowActions')}</span>,
        meta: { fixed: true, headerClassName: 'w-12', cellClassName: 'w-12' },
        cell: ({ row }) => <RowActions actions={getActions(row.original)} />,
      },
    ]
  }, [t, f, categories, threshold, getActions])
}
