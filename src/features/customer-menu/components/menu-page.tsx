import { Link } from '@tanstack/react-router'
import { QrCode, SearchX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { CartPanel } from '@/features/cart/components/cart-panel'
import { FloatingCartBar } from '@/features/cart/components/floating-cart-bar'
import { selectOrderContext, tableScanned } from '@/features/cart/slice'
import { useMyOrders } from '@/features/customer-account/api/use-customer'
import { useDebouncedValue } from '@/hooks/use-debounce'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { isApiError } from '@/services/api'
import { useMenu, useTable } from '../api/use-menu'
import { MenuModeProvider } from '../hooks/menu-mode'
import { sectionDomId, useScrollSpy } from '../hooks/use-scroll-spy'
import { type ItemAvailability, itemAvailability } from '../lib/availability'
import { DEFAULT_FILTERS, filterBounds, filterItems, type MenuFilters } from '../lib/filter-menu'
import type { MenuItem, MenuResponse } from '../schemas/menu.schema'
import { CategoryNav } from './category-nav'
import { FilterChips } from './filter-chips'
import { FiltersSheet } from './filters-sheet'
import { ItemTile } from './item-tile'
import { MenuItemCard } from './menu-item-card'
import { MenuSearchBar } from './menu-search-bar'
import { MenuSkeleton } from './menu-skeleton'
import { OffersCarousel } from './offers-carousel'
import { OrderTypeSwitch } from './order-type-switch'
import { RestaurantHero } from './restaurant-hero'
import { TableBar } from './table-bar'

/** Sticky header (56px) + category tabs (56px) */
const STICKY_OFFSET = 112

/**
 * The storefront menu. With a `tableToken` (from a table QR code) it is the dine-in menu:
 * the table is detected, locked, and the dine-in extras are shown.
 */
export function MenuPage({ tableToken }: { tableToken?: string }) {
  const { t } = useTranslation()
  const menu = useMenu()
  const table = useTable(tableToken)
  const dispatch = useAppDispatch()
  const context = useAppSelector(selectOrderContext)
  useDocumentTitle(
    tableToken && table.data
      ? t('shop.table.title', { number: table.data.number })
      : t('shop.menu.title'),
  )

  // Remember the scanned table: dine-in, its own cart, and the way back from other pages
  const scanned = table.data
  useEffect(() => {
    if (!scanned) return
    if (context.table?.token === scanned.token && context.orderType === 'dineIn') return
    dispatch(
      tableScanned({ token: scanned.token, number: scanned.number, branchId: scanned.branch.id }),
    )
  }, [scanned, context.table?.token, context.orderType, dispatch])

  if (tableToken && table.isError) {
    const invalid = isApiError(table.error) && table.error.status >= 400 && table.error.status < 500
    return invalid ? (
      <EmptyState
        icon={QrCode}
        title={t('shop.table.invalidTitle')}
        description={t('shop.table.invalidDescription')}
        className="min-h-[60vh]"
        action={
          <Button asChild size="lg">
            <Link to="/menu">{t('shop.table.browseMenu')}</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        error={table.error}
        onRetry={() => void table.refetch()}
        retrying={table.isFetching}
        className="min-h-[60vh]"
      />
    )
  }

  if (menu.isPending || (tableToken && table.isPending)) return <MenuSkeleton />
  if (menu.isError)
    return (
      <ErrorState
        error={menu.error}
        onRetry={() => void menu.refetch()}
        retrying={menu.isFetching}
        className="min-h-[60vh]"
      />
    )

  return (
    <MenuModeProvider tableToken={tableToken}>
      <MenuContent data={menu.data} tableToken={tableToken} />
    </MenuModeProvider>
  )
}

function MenuContent({ data, tableToken }: { data: MenuResponse; tableToken?: string }) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const now = useNow(60_000)
  const { orderType } = useAppSelector(selectOrderContext)
  const table = useTable(tableToken)
  const signedIn = useAppSelector((s) => Boolean(s.customer.token))
  const myOrders = useMyOrders()

  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query, 250)
  const [filters, setFilters] = useState<MenuFilters>(DEFAULT_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const searching = debouncedQuery.trim() !== '' || filters !== DEFAULT_FILTERS

  const categories = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data])
  const availability = useMemo(() => {
    const map = new Map<string, ItemAvailability>()
    for (const item of data.items)
      map.set(item.id, itemAvailability(item, categories.get(item.categoryId), now))
    return map
  }, [data, categories, now])

  const visible = useMemo(
    () => filterItems(data.items, { query: debouncedQuery, filters, orderType }),
    [data, debouncedQuery, filters, orderType],
  )
  // Available items first within a section, keeping the chosen order otherwise
  const sections = useMemo(() => {
    const rank = (i: MenuItem) => (availability.get(i.id)?.status === 'available' ? 0 : 1)
    return data.categories
      .map((category) => ({
        category,
        items: visible
          .filter((i) => i.categoryId === category.id)
          .sort((a, b) => rank(a) - rank(b)),
      }))
      .filter((s) => s.items.length > 0)
  }, [data, visible, availability])

  const bounds = useMemo(() => filterBounds(data.items, orderType), [data, orderType])
  const { active, jumpTo } = useScrollSpy(
    sections.map((s) => s.category.id),
    STICKY_OFFSET,
  )

  const bestSellers = useMemo(
    () =>
      data.items
        .filter((i) => i.tags.includes('bestSeller'))
        .sort((a, b) => b.popularity - a.popularity),
    [data],
  )
  const orderAgain = useMemo(() => {
    if (!signedIn || !myOrders.data) return []
    const ids = [...new Set(myOrders.data.flatMap((o) => o.lines.map((l) => l.itemId)))]
    return ids
      .map((id) => data.items.find((i) => i.id === id))
      .filter((i): i is MenuItem => Boolean(i))
      .slice(0, 10)
  }, [signedIn, myOrders.data, data])

  return (
    <div className="pb-10">
      <RestaurantHero restaurant={data.restaurant} now={now}>
        {tableToken && table.data ? <TableBar table={table.data} /> : <OrderTypeSwitch />}
      </RestaurantHero>

      <div className="mx-auto mt-8 max-w-6xl px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="min-w-0 space-y-6">
          {!searching && <OffersCarousel offers={data.offers} />}

          <div className="space-y-3">
            <MenuSearchBar
              query={query}
              onQueryChange={setQuery}
              filters={filters}
              onOpenFilters={() => setFiltersOpen(true)}
            />
            <FilterChips filters={filters} onChange={setFilters} />
          </div>

          {sections.length > 0 && (
            <CategoryNav
              categories={sections.map((s) => s.category)}
              activeId={active}
              onSelect={jumpTo}
            />
          )}

          {!searching && orderAgain.length > 0 && (
            <ItemRow
              id="order-again"
              title={t('shop.menu.orderAgain')}
              items={orderAgain}
              availability={availability}
            />
          )}
          {!searching && bestSellers.length > 0 && (
            <ItemRow
              id="best-sellers"
              title={t('shop.menu.bestSellers')}
              items={bestSellers}
              availability={availability}
            />
          )}

          {searching && (
            <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
              {t('shop.search.results', { count: visible.length })}
            </p>
          )}

          {sections.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={t('shop.search.emptyTitle')}
              description={t('shop.search.emptyDescription')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery('')
                    setFilters(DEFAULT_FILTERS)
                  }}
                >
                  {t('shop.filters.clearAll')}
                </Button>
              }
            />
          ) : (
            sections.map(({ category, items }, sectionIndex) => (
              <section
                key={category.id}
                id={sectionDomId(category.id)}
                aria-labelledby={`${sectionDomId(category.id)}-title`}
                className="content-auto scroll-mt-28"
              >
                <h2
                  id={`${sectionDomId(category.id)}-title`}
                  tabIndex={-1}
                  className="mb-3 text-xl font-bold tracking-tight outline-none"
                >
                  {localized(category)}
                  <span className="ms-2 text-sm font-medium text-muted-foreground">
                    {items.length}
                  </span>
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {items.map((item, i) => (
                    <MenuItemCard
                      key={item.id}
                      item={item}
                      availability={availability.get(item.id)!}
                      orderType={orderType}
                      priority={sectionIndex === 0 && i < 2}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        <aside className="hidden lg:block" aria-label={t('shop.cart.yourOrder')}>
          <div className="sticky top-20">
            <CartPanel />
          </div>
        </aside>
      </div>

      <FloatingCartBar />
      <FiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        filters={filters}
        onApply={setFilters}
        bounds={bounds}
        countFor={(draft) =>
          filterItems(data.items, { query: debouncedQuery, filters: draft, orderType }).length
        }
      />
    </div>
  )
}

function ItemRow({
  id,
  title,
  items,
  availability,
}: {
  id: string
  title: string
  items: MenuItem[]
  availability: Map<string, ItemAvailability>
}) {
  const { orderType } = useAppSelector(selectOrderContext)
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="mb-3 text-lg font-bold tracking-tight">
        {title}
      </h2>
      <div className="scrollbar-none -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 lg:mx-0 lg:px-0">
        {items.map((item) => (
          <ItemTile
            key={item.id}
            item={item}
            availability={availability.get(item.id)!}
            orderType={orderType}
          />
        ))}
      </div>
    </section>
  )
}
