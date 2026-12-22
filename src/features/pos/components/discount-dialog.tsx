import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useOpsSettings } from '@/features/orders/api/use-ops'
import { NumPad } from '@/features/orders/components/num-pad'
import { DISCOUNT_REASONS, type Discount } from '@/features/orders/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import type { PosDialog } from './pos-context'
import { usePos } from './pos-context'

type Target = Extract<PosDialog, { kind: 'discount' }>['target']

/** Percent or amount, with a reason. Over the limit (or without the right) asks for a manager. */
export function DiscountDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const { t } = useTranslation()
  const { currency, localized } = useLocale()
  const { order, state, dispatch, saved, actions } = usePos()
  const settings = useOpsSettings()
  const canDiscount = usePermission('pos.discount')

  const current: Discount | null =
    target === 'order'
      ? saved
        ? saved.discount
        : state.discount
      : 'lineKey' in target
        ? (state.lines.find((l) => l.key === target.lineKey)?.discount ?? null)
        : (order.items.find((i) => i.id === target.itemId)?.discount ?? null)
  const item =
    target === 'order'
      ? null
      : order.items.find((i) => i.id === ('lineKey' in target ? target.lineKey : target.itemId))

  const [type, setType] = useState<Discount['type']>(current?.type ?? 'percent')
  const [value, setValue] = useState(current ? String(current.value) : '')
  const [reason, setReason] = useState(current?.reason ?? '')
  const [other, setOther] = useState('')
  const [busy, setBusy] = useState(false)

  const amount = Number(value) || 0
  const limit = settings.data
  const overLimit =
    !canDiscount ||
    (limit &&
      (type === 'percent'
        ? amount > limit.discountLimitPercent
        : amount > limit.discountLimitAmount))
  const finalReason = reason === 'other' ? other.trim() : reason
  const valid = amount > 0 && (type === 'amount' || amount <= 100) && Boolean(finalReason)

  const apply = async (discount: Discount | null) => {
    setBusy(true)
    try {
      if (target === 'order') {
        if (saved) await actions.orderDiscount(saved.id, discount)
        else dispatch({ type: 'discount', discount })
      } else if ('lineKey' in target) {
        dispatch({ type: 'update', key: target.lineKey, patch: { discount } })
      } else if (saved) {
        await actions.itemDiscount(saved.id, target.itemId, discount)
      }
      onClose()
    } catch {
      /* toasted by the action */
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {item
              ? t('pos.discount.lineTitle', { item: localized(item) })
              : t('pos.discount.orderTitle')}
          </DialogTitle>
          <DialogDescription>
            {limit
              ? t('pos.discount.limit', {
                  percent: limit.discountLimitPercent,
                  amount: currency(limit.discountLimitAmount),
                })
              : t('pos.discount.description')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {(['percent', 'amount'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={type === k}
              onClick={() => setType(k)}
              className={cn(
                'h-12 rounded-xl border font-semibold',
                type === k
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'bg-card text-muted-foreground',
              )}
            >
              {t(`pos.discount.${k}`)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {type === 'percent' &&
            [5, 10, 15, 20, 50].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setValue(String(p))}
                className={cn(
                  'h-12 flex-1 rounded-xl border text-sm font-semibold',
                  amount === p ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                )}
              >
                {p}%
              </button>
            ))}
        </div>
        <div
          className="rounded-xl bg-muted/60 px-4 py-3 text-end text-3xl font-bold tabular-nums"
          dir="ltr"
        >
          {type === 'percent' ? `${amount}%` : currency(amount)}
        </div>
        <NumPad value={value} onChange={setValue} />
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('pos.discount.reason')}</p>
          <div className="flex flex-wrap gap-2">
            {DISCOUNT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={cn(
                  'min-h-12 rounded-xl border px-3 text-sm font-medium',
                  reason === r ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                )}
              >
                {t(`ops.discountReason.${r}`)}
              </button>
            ))}
          </div>
          {reason === 'other' && (
            <Input
              value={other}
              onChange={(e) => setOther(e.target.value)}
              maxLength={80}
              className="h-12"
              placeholder={t('pos.discount.otherPlaceholder')}
            />
          )}
        </div>
        {overLimit && amount > 0 && (
          <p className="flex items-center gap-2 text-sm font-medium text-warning">
            <ShieldCheck className="size-4" />
            {t('pos.discount.needsManager')}
          </p>
        )}
        <DialogFooter className="sm:justify-between">
          {current ? (
            <Button variant="ghost" size="xl" onClick={() => void apply(null)} disabled={busy}>
              {t('pos.discount.remove')}
            </Button>
          ) : (
            <span />
          )}
          <Button
            size="xl"
            disabled={!valid}
            loading={busy}
            onClick={() =>
              void apply({ type, value: amount, reason: finalReason, approvedBy: null })
            }
            data-testid="discount-apply"
          >
            {t('pos.discount.apply')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
