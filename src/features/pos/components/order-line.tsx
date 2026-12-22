import { AlertTriangle, Ban, Percent, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { KitchenStatusBadge } from '@/features/orders/components/order-badges'
import { Stepper } from '@/features/orders/components/num-pad'
import { lineNet } from '@/features/orders/lib/order-totals'
import type { OrderItem } from '@/features/orders/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { useLongPress } from '../hooks/use-long-press'

const REVEAL = 96

/**
 * One ticket line. Tap selects it (quick quantity), long-press opens every action, and a
 * swipe towards the start reveals Remove (unsent) or Void (sent).
 */
export function OrderLine({
  item,
  draft,
  selected,
  onSelect,
  onOpen,
  onQuantity,
  onSwipeAction,
  readOnly,
}: {
  item: OrderItem
  /** Not saved yet (only on this till) */
  draft: boolean
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onQuantity?: (quantity: number) => void
  onSwipeAction: () => void
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const { localized, currency, isRtl } = useLocale()
  /** How far the line is swiped open (0…REVEAL px) */
  const [reveal, setReveal] = useState(0)
  const drag = useRef<{ x: number; y: number; base: number; active: boolean } | null>(null)
  const justDragged = useRef(false)
  const voided = item.kitchenStatus === 'voided'
  const sent = item.round > 0
  const press = useLongPress({ onLongPress: onOpen, onClick: onSelect })
  const pressHandlers = press()
  // Swiping towards the start opens the action: left in English, right in Arabic
  const sign = isRtl ? 1 : -1

  const onPointerDown = (e: React.PointerEvent) => {
    pressHandlers.onPointerDown(e)
    if (readOnly || voided) return
    drag.current = { x: e.clientX, y: e.clientY, base: reveal, active: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    pressHandlers.onPointerMove(e)
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.active && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - d.y)) d.active = true
    if (d.active) setReveal(Math.max(0, Math.min(REVEAL, d.base + dx * sign)))
  }
  const onPointerUp = (e: React.PointerEvent) => {
    pressHandlers.onPointerUp()
    const d = drag.current
    drag.current = null
    if (!d?.active) return
    e.preventDefault()
    justDragged.current = true
    setReveal((r) => (r > REVEAL / 2 ? REVEAL : 0))
  }

  const name = localized(item)
  const size = item.sizeNameEn
    ? localized({ nameEn: item.sizeNameEn, nameAr: item.sizeNameAr ?? '' })
    : null

  return (
    <li
      className="relative overflow-hidden rounded-xl"
      data-testid="order-line"
      data-draft={draft || undefined}
    >
      {!readOnly && !voided && (
        <button
          type="button"
          onClick={() => {
            setReveal(0)
            onSwipeAction()
          }}
          tabIndex={reveal ? 0 : -1}
          aria-hidden={!reveal}
          // Hidden until swiped: the selected tint and dashed draft border would let it show through
          className={cn(
            'absolute inset-y-0 end-0 flex w-24 flex-col items-center justify-center gap-1 bg-destructive text-xs font-semibold text-destructive-foreground',
            !reveal && 'invisible',
          )}
        >
          {sent ? <Ban className="size-5" /> : <Trash2 className="size-5" />}
          {sent ? t('pos.line.void') : t('pos.line.remove')}
        </button>
      )}
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onOpen()
        }}
        {...pressHandlers}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClick={() => {
          if (justDragged.current) {
            justDragged.current = false
            return
          }
          if (reveal) {
            setReveal(0)
            return
          }
          pressHandlers.onClick()
        }}
        className={cn(
          'relative flex touch-pan-y select-none gap-3 border bg-card px-3 py-2.5 transition-[transform,background-color] duration-150',
          'rounded-xl',
          selected && 'border-primary/50 bg-primary/5',
          draft && 'border-dashed',
          voided && 'opacity-60',
        )}
        style={{ transform: `translateX(${reveal * sign}px)` }}
      >
        <span className="min-w-7 pt-0.5 text-base font-bold tabular-nums">{item.quantity}×</span>
        <div className="min-w-0 flex-1">
          <p className={cn('font-medium leading-snug', voided && 'line-through')}>
            {name}
            {size && <span className="text-muted-foreground"> · {size}</span>}
          </p>
          {item.modifiers.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {item.modifiers.map((m) => localized(m)).join(' · ')}
            </p>
          )}
          {item.note && (
            <p
              className={cn(
                'mt-0.5 text-xs font-medium',
                item.allergy ? 'text-destructive' : 'text-warning',
              )}
            >
              {item.allergy && <AlertTriangle className="me-1 inline size-3" />}
              {item.note}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {item.seat != null && (
              <Badge variant="muted">{t('pos.line.seatShort', { seat: item.seat })}</Badge>
            )}
            {item.course != null && (
              <Badge variant="muted">{t('pos.line.courseShort', { course: item.course })}</Badge>
            )}
            {item.discount && (
              <Badge variant="gold">
                <Percent />
                {item.discount.type === 'percent'
                  ? `${item.discount.value}%`
                  : currency(item.discount.value)}
              </Badge>
            )}
            {sent && <KitchenStatusBadge status={item.kitchenStatus} />}
            {voided && item.voidReason && (
              <span className="text-xs text-destructive">{item.voidedBy?.name}</span>
            )}
            {draft && <Badge variant="info">{t('pos.line.new')}</Badge>}
          </div>
          {selected && onQuantity && !readOnly && !sent && (
            <div
              className="mt-2"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <Stepper value={item.quantity} onChange={onQuantity} label={t('pos.line.quantity')} />
            </div>
          )}
        </div>
        <span className={cn('pt-0.5 text-sm font-semibold tabular-nums', voided && 'line-through')}>
          {currency(lineNet(item))}
        </span>
      </div>
    </li>
  )
}
