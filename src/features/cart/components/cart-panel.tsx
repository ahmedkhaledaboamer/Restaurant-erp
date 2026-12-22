import { Link } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ItemDetailsSheet } from '@/features/customer-menu/components/item-details-sheet'
import { useLocale } from '@/hooks/use-locale'
import { useAppSelector } from '@/app/hooks'
import { type PricedLine, useCartSummary } from '../hooks/use-cart-summary'
import { selectOrderContext } from '../slice'
import { CartLineItem } from './cart-line-item'
import { CartSummaryRows } from './cart-summary-rows'

/** Desktop: the cart next to the menu, always in view. */
export function CartPanel() {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const context = useAppSelector(selectOrderContext)
  const { lines, orderable, totals, cart } = useCartSummary()
  const [editing, setEditing] = useState<PricedLine | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  return (
    <section
      aria-labelledby="cart-panel-title"
      className="flex max-h-[calc(100dvh-6rem)] flex-col rounded-3xl border bg-card shadow-card"
    >
      <header className="border-b px-5 py-4">
        <h2 id="cart-panel-title" className="text-lg font-bold">
          {t('shop.cart.yourOrder')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {context.orderType === 'dineIn' && context.table
            ? t('shop.orderType.table', { number: context.table.number })
            : t(`shop.orderType.${context.orderType}`)}
        </p>
      </header>

      {lines.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
            <ShoppingBag className="size-6" aria-hidden />
          </div>
          <p className="font-medium">{t('shop.cart.emptyTitle')}</p>
          <p className="text-sm text-muted-foreground">{t('shop.cart.emptyPanel')}</p>
        </div>
      ) : (
        <>
          <ul className="min-h-0 flex-1 divide-y overflow-y-auto px-5">
            {lines.map((line) => (
              <CartLineItem
                key={line.key}
                line={line}
                compact
                onEdit={(l) => {
                  setEditing(l)
                  setEditOpen(true)
                }}
              />
            ))}
          </ul>
          <div className="space-y-4 border-t px-5 py-4">
            <CartSummaryRows
              totals={totals}
              promoCode={cart.promo?.code}
              deliveryPending={context.orderType === 'delivery' && !context.zoneId}
            />
            <Button
              asChild
              size="xl"
              className="w-full justify-between"
              disabled={!orderable.length}
            >
              <Link to="/checkout">
                <span>{t('shop.cart.checkout')}</span>
                <span className="tabular-nums">{currency(totals.total)}</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link to="/cart">{t('shop.cart.viewFull')}</Link>
            </Button>
          </div>
        </>
      )}
      <ItemDetailsSheet
        item={editing?.item}
        editLine={editing ?? undefined}
        open={editOpen}
        onOpenChange={setEditOpen}
        onExitComplete={() => setEditing(null)}
      />
    </section>
  )
}
