import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { SortingState } from '@tanstack/react-table'
import {
  CheckCircle2,
  FolderInput,
  LayoutGrid,
  List,
  PackageX,
  Pencil,
  Plus,
  Tag,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import {
  DataTable,
  type FilterDef,
  type RowAction,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DIETARY_TAGS } from '@/features/customer-menu/schemas/menu.schema'
import { STATIONS } from '@/features/orders/schemas/order.schema'
import { useBoSettings } from '@/features/recipes/api/use-recipes'
import { usePermissions } from '@/hooks/use-permission'
import { storage } from '@/lib/storage'
import { cn } from '@/lib/utils'
import {
  fetchAllAdminItems,
  useAdminCategories,
  useAdminItems,
  useBulkItems,
  useDeleteItem,
} from '../api/use-menu-admin'
import type { AdminMenuItem } from '../schemas/menu-admin.schema'
import { BulkPriceDialog } from './bulk-price-dialog'
import { AvailabilityBadge, CostPct, ItemThumb } from './item-badges'
import { MenuTabs } from './menu-tabs'
import { useItemColumns } from './use-item-columns'

const routeApi = getRouteApi('/_app/menu-management/')
const DEFAULT_SORT: SortingState = [{ id: 'category', desc: false }]
const VIEW_KEY = 'menuItems.view'

export function ItemsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const can = usePermissions()
  const confirm = useConfirm()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const categories = useAdminCategories()
  const settings = useBoSettings()
  const bulk = useBulkItems()
  const remove = useDeleteItem()
  const threshold = settings.data?.costThresholdPct ?? 35
  const [view, setViewState] = useState<'table' | 'grid'>(() => storage.get(VIEW_KEY, 'table'))
  const setView = (v: 'table' | 'grid') => {
    setViewState(v)
    storage.set(VIEW_KEY, v)
  }
  const [priceIds, setPriceIds] = useState<string[] | null>(null)
  const [moveIds, setMoveIds] = useState<string[] | null>(null)
  const clearSelection = useRef<() => void>(() => {})

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'category',
        label: t('bo.menu.fields.category'),
        type: 'multiSelect',
        options: (categories.data ?? []).map((c) => ({ value: c.id, label: f.localized(c) })),
      },
      {
        id: 'tags',
        label: t('bo.menu.fields.tags'),
        type: 'multiSelect',
        icon: Tag,
        options: DIETARY_TAGS.map((tag) => ({ value: tag, label: t(`shop.tags.${tag}`) })),
      },
      {
        id: 'availability',
        label: t('bo.menu.fields.availability'),
        type: 'status',
        options: [
          {
            value: 'available',
            label: t('bo.menu.availability.available'),
            dotClassName: 'bg-success',
          },
          {
            value: 'soldOut',
            label: t('bo.menu.availability.soldOut'),
            dotClassName: 'bg-destructive',
          },
          {
            value: 'hidden',
            label: t('bo.menu.availability.hidden'),
            dotClassName: 'bg-muted-foreground',
          },
        ],
      },
      { id: 'costPct', label: t('bo.menu.fields.costPct'), type: 'numberRange', unit: '%' },
      {
        id: 'price',
        label: t('bo.menu.fields.price'),
        type: 'numberRange',
        unit: t('common.currency'),
      },
      {
        id: 'station',
        label: t('bo.menu.fields.station'),
        type: 'multiSelect',
        options: STATIONS.map((s) => ({ value: s, label: t(`ops.station.${s}`) })),
      },
    ],
    [t, f, categories.data],
  )

  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = useAdminItems(toListQuery(state))

  const openItem = useCallback(
    (item: AdminMenuItem) =>
      void go({ to: '/menu-management/items/$itemId', params: { itemId: item.id } }),
    [go],
  )

  const getActions = useCallback(
    (item: AdminMenuItem): RowAction[] => [
      { label: t('common.edit'), icon: Pencil, onSelect: () => openItem(item) },
      {
        label: item.isAvailable
          ? t('bo.menu.actions.markSoldOut')
          : t('bo.menu.actions.markAvailable'),
        icon: item.isAvailable ? PackageX : CheckCircle2,
        permission: 'menu.edit',
        onSelect: () =>
          bulk.mutate({
            ids: [item.id],
            action: { type: 'availability', isAvailable: !item.isAvailable },
          }),
      },
      {
        label: t('common.delete'),
        icon: Trash2,
        destructive: true,
        separator: true,
        permission: 'menu.delete',
        onSelect: async () => {
          const ok = await confirm({
            title: t('bo.menu.confirm.deleteTitle', { name: f.localized(item) }),
            description: t('bo.menu.confirm.deleteDescription'),
            confirmLabel: t('common.delete'),
            destructive: true,
          })
          if (ok) remove.mutate(item.id)
        },
      },
    ],
    [t, f, bulk, remove, confirm, openItem],
  )

  const columns = useItemColumns({ categories: categories.data ?? [], threshold, getActions })
  const canEdit = can('menu.edit')

  return (
    <>
      <PageHeader
        title={t('nav.menu')}
        description={t('bo.menu.description')}
        breadcrumbs={[{ label: t('nav.groups.menuStock') }, { label: t('nav.menu') }]}
        actions={
          <Can permission="menu.create">
            <Button
              onClick={() =>
                void go({ to: '/menu-management/items/$itemId', params: { itemId: 'new' } })
              }
            >
              <Plus />
              {t('bo.menu.newItem')}
            </Button>
          </Can>
        }
      >
        <MenuTabs active="items" />
      </PageHeader>

      <DataTable
        tableId="menu-items"
        ariaLabel={t('bo.menu.tabs.items')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(i) => i.id}
        filters={filters}
        searchPlaceholder={t('bo.menu.searchPlaceholder')}
        onRowClick={openItem}
        enableSelection={canEdit}
        defaultHiddenColumns={['deliveryPrice', 'station']}
        toolbarExtra={
          <Segmented
            size="sm"
            aria-label={t('bo.menu.view')}
            value={view}
            onChange={setView}
            options={[
              { value: 'table', label: t('bo.menu.viewTable'), icon: List },
              { value: 'grid', label: t('bo.menu.viewGrid'), icon: LayoutGrid },
            ]}
          />
        }
        renderGrid={
          view === 'grid'
            ? (rows) => (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
                  {rows.map((row) => {
                    const item = row.original
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'group relative overflow-hidden rounded-xl border bg-card shadow-soft transition hover:border-primary/40',
                          row.getIsSelected() && 'border-primary ring-2 ring-primary/20',
                        )}
                      >
                        {canEdit && (
                          <Checkbox
                            checked={row.getIsSelected()}
                            onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
                            aria-label={t('table.selectRow')}
                            className="absolute start-2 top-2 z-10 bg-card"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => openItem(item)}
                          className="block w-full text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                        >
                          <ItemThumb
                            item={item}
                            className="aspect-[4/3] size-auto w-full rounded-none"
                          />
                          <div className="space-y-2 p-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="truncate font-medium">{f.localized(item)}</div>
                                <div className="num text-xs text-muted-foreground">
                                  #{item.code}
                                </div>
                              </div>
                              <div className="num shrink-0 font-semibold">
                                {f.money(item.price)}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <AvailabilityBadge item={item} />
                              <span className="text-muted-foreground">
                                {t('bo.menu.fields.costPct')}{' '}
                                <CostPct value={item.costPct} threshold={threshold} />
                              </span>
                            </div>
                          </div>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )
            : undefined
        }
        renderBulkActions={(rows, clear) => {
          clearSelection.current = clear
          const ids = rows.map((r) => r.id)
          return (
            <>
              <Button variant="ghost" size="sm" onClick={() => setMoveIds(ids)}>
                <FolderInput />
                {t('bo.menu.bulk.moveCategory')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  bulk.mutate(
                    { ids, action: { type: 'availability', isAvailable: true } },
                    { onSuccess: clear },
                  )
                }
              >
                <CheckCircle2 />
                {t('bo.menu.actions.markAvailable')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  bulk.mutate(
                    { ids, action: { type: 'availability', isAvailable: false } },
                    { onSuccess: clear },
                  )
                }
              >
                <PackageX />
                {t('bo.menu.actions.markSoldOut')}
              </Button>
              <Can permission="menu.changePrice">
                <Button variant="ghost" size="sm" onClick={() => setPriceIds(ids)}>
                  <Tag />
                  {t('bo.menu.bulk.updatePrices')}
                </Button>
              </Can>
            </>
          )
        }}
        emptyState={{
          icon: UtensilsCrossed,
          title: t('bo.menu.emptyTitle'),
          description: t('bo.menu.emptyDescription'),
        }}
        exportOptions={{
          fileName: 'menu-items',
          fetchAll: (s) => fetchAllAdminItems(toListQuery(s)),
        }}
      />

      <BulkPriceDialog
        ids={priceIds ?? []}
        open={priceIds !== null}
        onOpenChange={(open) => !open && setPriceIds(null)}
        onDone={() => clearSelection.current()}
      />
      <MoveCategoryDialog
        ids={moveIds}
        categories={(categories.data ?? []).map((c) => ({ id: c.id, label: f.localized(c) }))}
        onClose={() => setMoveIds(null)}
        onMove={(categoryId) =>
          bulk.mutate(
            { ids: moveIds ?? [], action: { type: 'category', categoryId } },
            {
              onSuccess: () => {
                setMoveIds(null)
                clearSelection.current()
              },
            },
          )
        }
        pending={bulk.isPending}
      />
    </>
  )
}

function MoveCategoryDialog({
  ids,
  categories,
  onClose,
  onMove,
  pending,
}: {
  ids: string[] | null
  categories: { id: string; label: string }[]
  onClose: () => void
  onMove: (categoryId: string) => void
  pending: boolean
}) {
  const { t } = useTranslation()
  const [categoryId, setCategoryId] = useState('')
  return (
    <Dialog open={ids !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('bo.menu.bulk.moveTitle', { count: ids?.length ?? 0 })}</DialogTitle>
          <DialogDescription>{t('bo.menu.bulk.moveDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="move-category">{t('bo.menu.fields.category')}</Label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger id="move-category">
              <SelectValue placeholder={t('bo.common.select')} />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!categoryId} loading={pending} onClick={() => onMove(categoryId)}>
            {t('bo.menu.bulk.move')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
