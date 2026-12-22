import { Link } from '@tanstack/react-router'
import { ArrowLeft, ShoppingBag, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMenu } from '@/features/customer-menu/api/use-menu'
import { ItemDetailsSheet } from '@/features/customer-menu/components/item-details-sheet'
import { OrderTypeSwitch } from '@/features/customer-menu/components/order-type-switch'
import { useMenuHome } from '@/features/customer-menu/hooks/use-menu-home'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { type PricedLine, useCartSummary } from '../hooks/use-cart-summary'
import { cartCleared, kitchenNoteChanged, selectOrderContext } from '../slice'
import { CartLineItem } from './cart-line-item'
import { CartSummaryRows } from './cart-summary-rows'
import { PromoCodeField } from './promo-code-field'
import { UpsellRow } from './upsell-row'

export function CartPage() {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const dispatch = useAppDispatch()
  const confirm = useConfirm()
  const home = useMenuHome()
  const menu = useMenu()
  const context = useAppSelector(selectOrderContext)
  const { cart, lines, orderable, totals, isLoading } = useCartSummary()
  const [editing, setEditing] = useState<PricedLine | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  useDocumentTitle(t('shop.cart.title'))

  const clear = async () => {
    const ok = await confirm({
      title: t('shop.cart.clearTitle'),
      description: t('shop.cart.clearDescription'),
      confirmLabel: t('shop.cart.clear'),
      destructive: true,
    })
    if (ok) dispatch(cartCleared())
  }

  const header = (
    <div className="flex items-center gap-2">
      <Button asChild variant="ghost" size="icon" className="size-11 rounded-full">
        <Link {...home} aria-label={t('shop.cart.backToMenu')}>
          <ArrowLeft className="size-5 rtl:rotate-180" />
        </Link>
      </Button>
      <h1 className="text-2xl font-bold tracking-tight">{t('shop.cart.title')}</h1>
      {lines.length > 0 && (
        <Button variant="ghost" className="ms-auto text-muted-foreground" onClick={clear}>
          <Trash2 aria-hidden />
          {t('shop.cart.clear')}
        </Button>
      )}
    </div>
  )

  if (lines.length === 0)
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        {header}
        <EmptyState
          icon={ShoppingBag}
          title={t('shop.cart.emptyTitle')}
          description={t('shop.cart.emptyDescription')}
          action={
            <Button asChild size="lg">
              <Link {...home}>{t('shop.cart.browseMenu')}</Link>
            </Button>
          }
        />
      </div>
    )

  if (menu.isError)
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        {header}
        <ErrorState
          error={menu.error}
          onRetry={() => void menu.refetch()}
          retrying={menu.isFetching}
        />
      </div>
    )

  const removedCount = lines.length - orderable.length

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
      <div className="min-w-0 space-y-6">
        {header}
        {context.orderType !== 'dineIn' && <OrderTypeSwitch />}
        {context.orderType === 'dineIn' && context.table && (
          <p className="rounded-xl bg-primary/5 px-4 py-3 text-sm font-medium text-primary">
            {t('shop.cart.dineInNote', { number: context.table.number })}
          </p>
        )}

        <section
          aria-labelledby="cart-items-title"
          className="rounded-2xl border bg-card px-4 shadow-soft"
        >
          <h2 id="cart-items-title" className="sr-only">
            {t('shop.cart.items')}
          </h2>
          {isLoading ? (
            <div className="space-y-4 py-4" aria-busy="true">
              {lines.map((l) => (
                <div key={l.key} className="flex gap-3">
                  <Skeleton className="size-[72px] rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                    <Skeleton className="h-9 w-28 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ul className="divide-y">
              {lines.map((line) => (
                <CartLineItem
                  key={line.key}
                  line={line}
                  onEdit={(l) => {
                    setEditing(l)
                    setEditOpen(true)
                  }}
                />
              ))}
            </ul>
          )}
        </section>
        {removedCount > 0 && (
          <p role="status" className="text-sm text-destructive">
            {t('shop.cart.unavailableNote', { count: removedCount })}
          </p>
        )}

        <UpsellRow />

        <div>
          <label htmlFor="kitchen-note" className="font-semibold">
            {t('shop.cart.kitchenNote')}
          </label>
          <textarea
            id="kitchen-note"
            value={cart.kitchenNote}
            onChange={(e) => dispatch(kitchenNoteChanged(e.target.value))}
            rows={2}
            maxLength={200}
            placeholder={t('shop.cart.kitchenNotePlaceholder')}
            className="mt-2 w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base placeholder:text-muted-foreground focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15"
          />
        </div>
      </div>

      <aside className="mt-6 lg:mt-0" aria-labelledby="cart-summary-title">
        <div className="space-y-4 rounded-2xl border bg-card p-5 shadow-soft lg:sticky lg:top-20">
          <h2 id="cart-summary-title" className="text-lg font-bold">
            {t('shop.summary.title')}
          </h2>
          <PromoCodeField cart={cart} totals={totals} />
          <CartSummaryRows
            totals={totals}
            promoCode={cart.promo?.code}
            deliveryPending={context.orderType === 'delivery' && !context.zoneId}
          />
          {/* Phones: the checkout button sits in a bar at the bottom */}
          <Button
            asChild
            size="xl"
            className="hidden w-full justify-between lg:flex"
            disabled={!orderable.length}
          >
            <Link to="/checkout">
              <span>{t('shop.cart.checkout')}</span>
              <span className="tabular-nums">{currency(totals.total)}</span>
            </Link>
          </Button>
        </div>
      </aside>

      <div className="h-24 lg:hidden" aria-hidden />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        {orderable.length ? (
          <Button asChild size="xl" className="w-full justify-between">
            <Link to="/checkout">
              <span>{t('shop.cart.checkout')}</span>
              <span className="tabular-nums">{currency(totals.total)}</span>
            </Link>
          </Button>
        ) : (
          <Button size="xl" className="w-full" disabled>
            {t('shop.cart.checkout')}
          </Button>
        )}
      </div>

      <ItemDetailsSheet
        item={editing?.item}
        editLine={editing ?? undefined}
        open={editOpen}
        onOpenChange={setEditOpen}
        onExitComplete={() => setEditing(null)}
      />
    </div>
  )
}
