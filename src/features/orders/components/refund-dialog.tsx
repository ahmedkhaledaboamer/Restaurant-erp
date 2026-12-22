import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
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
import { Label } from '@/components/ui/label'
import { toAed, toFils } from '@/features/cart/lib/pricing'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { opsApi } from '@/services/api'
import { useOrderMutation } from '../api/use-ops'
import { withApproval } from '../lib/approval'
import { lineNet } from '../lib/order-totals'
import type { OrderListRow } from '../schemas/ops.schema'
import { REFUND_REASONS, type TenderMethod } from '../schemas/order.schema'
import { Stepper } from './num-pad'

/** Quantity of an item already refunded on earlier refunds. */
const refundedQty = (order: OrderListRow, itemId: string) =>
  order.refunds
    .flatMap((r) => r.items ?? [])
    .filter((x) => x.itemId === itemId)
    .reduce((n, x) => n + x.quantity, 0)

/**
 * Full or partial (by item) refund. Always needs a reason and a manager's PIN; the amount of a
 * partial refund is the items' share of what the guest paid (same rule as the server).
 */
export function RefundDialog({ order, onClose }: { order: OrderListRow; onClose: () => void }) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const [mode, setMode] = useState<'full' | 'items'>('full')
  const [picks, setPicks] = useState<Record<string, number>>({})
  const [reason, setReason] = useState<string>('')
  const [other, setOther] = useState('')
  const [method, setMethod] = useState<TenderMethod>(order.payments[0]?.method ?? 'cash')
  const [touched, setTouched] = useState(false)
  const refund = useOrderMutation((approvalId: string) =>
    opsApi.refund(order.id, {
      items:
        mode === 'items'
          ? Object.entries(picks)
              .filter(([, q]) => q > 0)
              .map(([itemId, quantity]) => ({ itemId, quantity }))
          : null,
      reason: reason === 'other' ? other.trim() : reason,
      method,
      approvalId,
    }),
  )

  const active = order.items.filter((i) => i.kitchenStatus !== 'voided')
  const refundable = Math.max(0, toFils(order.totals.paid) - toFils(order.totals.refunded))
  const weight = active.reduce((s, i) => s + toFils(lineNet(i)), 0) || 1
  const itemsFils = active.reduce((s, i) => {
    const q = picks[i.id] ?? 0
    return q > 0 ? s + Math.round((toFils(lineNet(i, q)) * toFils(order.totals.total)) / weight) : s
  }, 0)
  const amount = toAed(Math.min(refundable, mode === 'full' ? refundable : itemsFils))
  const reasonText = reason === 'other' ? other.trim() : reason
  const valid = amount > 0 && reasonText.length >= 2

  const submit = async () => {
    setTouched(true)
    if (!valid) return
    try {
      await withApproval('refund', (approvalId) => refund.mutateAsync(approvalId ?? ''), {
        always: true,
      })
      toast.success(t('orders.refund.done', { amount: currency(amount), number: order.number }))
      onClose()
    } catch {
      /* cancelled PIN or a server error (already toasted) */
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('orders.refund.title', { number: order.number })}</DialogTitle>
          <DialogDescription>
            {t('orders.refund.refundable', { amount: currency(toAed(refundable)) })}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60dvh] space-y-5 overflow-y-auto">
          <div
            className="grid grid-cols-2 gap-2"
            role="radiogroup"
            aria-label={t('orders.refund.mode')}
          >
            {(['full', 'items'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  'h-12 rounded-xl border text-sm font-semibold',
                  mode === m ? 'border-primary bg-primary/10 text-primary' : 'bg-background',
                )}
              >
                {t(`orders.refund.${m}`)}
              </button>
            ))}
          </div>

          {mode === 'items' && (
            <ul className="space-y-1.5">
              {active.map((item) => {
                const left = item.quantity - refundedQty(order, item.id)
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border px-3 py-1.5"
                  >
                    <span
                      className={cn(
                        'min-w-0 flex-1 text-sm',
                        left <= 0 && 'text-muted-foreground line-through',
                      )}
                    >
                      {item.quantity}× {localized(item)}
                    </span>
                    <Stepper
                      value={picks[item.id] ?? 0}
                      min={0}
                      max={Math.max(0, left)}
                      disabled={left <= 0}
                      onChange={(q) => setPicks((p) => ({ ...p, [item.id]: q }))}
                      label={localized(item)}
                    />
                  </li>
                )
              })}
            </ul>
          )}

          <div className="space-y-2">
            <Label>{t('orders.refund.reason')}</Label>
            <div className="flex flex-wrap gap-2">
              {REFUND_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={reason === r}
                  onClick={() => setReason(r)}
                  className={cn(
                    'h-11 rounded-full border px-4 text-sm font-medium',
                    reason === r ? 'border-primary bg-primary/10 text-primary' : 'bg-background',
                  )}
                >
                  {t(`ops.refundReason.${r}`)}
                </button>
              ))}
            </div>
            {reason === 'other' && (
              <Input
                className="h-12"
                value={other}
                maxLength={80}
                onChange={(e) => setOther(e.target.value)}
                placeholder={t('orders.refund.otherPlaceholder')}
                aria-label={t('orders.refund.reason')}
              />
            )}
            {touched && reasonText.length < 2 && (
              <p className="text-xs text-destructive">{t('orders.refund.reasonRequired')}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label>{t('orders.refund.method')}</Label>
            <div className="grid grid-cols-3 gap-2" role="radiogroup">
              {(['cash', 'card', 'online'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={method === m}
                  onClick={() => setMethod(m)}
                  className={cn(
                    'h-12 rounded-xl border text-sm font-semibold',
                    method === m ? 'border-primary bg-primary/10 text-primary' : 'bg-background',
                  )}
                >
                  {t(`ops.method.${m}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter className="items-center">
          <p className="me-auto text-lg font-bold tabular-nums">{currency(amount)}</p>
          <Button variant="outline" size="lg" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            size="lg"
            disabled={amount <= 0}
            loading={refund.isPending}
            onClick={() => void submit()}
            data-testid="refund-submit"
          >
            {t('orders.refund.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
