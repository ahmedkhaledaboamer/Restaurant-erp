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
import { NumPad } from '@/features/orders/components/num-pad'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { useCashMovement } from '../api/use-shifts'
import { CASH_IN_REASONS, CASH_OUT_REASONS } from '../schemas/shift.schema'

/** Pay-in / pay-out with a reason. Pay-outs over the limit (or without the right) need a manager. */
export function CashMovementDialog({
  shiftId,
  type: initialType,
  open,
  onOpenChange,
}: {
  shiftId: string
  type: 'in' | 'out'
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const [type, setType] = useState(initialType)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState<string>('')
  const [other, setOther] = useState('')
  const move = useCashMovement(shiftId)
  const reasons = type === 'out' ? CASH_OUT_REASONS : CASH_IN_REASONS
  const value = Number(amount) || 0
  const finalReason = reason === 'other' ? other.trim() : reason
  const valid = value > 0 && Boolean(finalReason)

  const reset = () => {
    setAmount('')
    setReason('')
    setOther('')
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (o) setType(initialType)
        else reset()
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('shifts.cash.title')}</DialogTitle>
          <DialogDescription>{t('shifts.cash.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {(['in', 'out'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={type === k}
              onClick={() => {
                setType(k)
                setReason('')
              }}
              className={cn(
                'h-12 rounded-xl border font-semibold transition',
                type === k
                  ? k === 'in'
                    ? 'border-success bg-success/10 text-success'
                    : 'border-warning bg-warning/10 text-warning'
                  : 'bg-card text-muted-foreground',
              )}
            >
              {t(`shifts.cash.${k}`)}
            </button>
          ))}
        </div>
        <div className="rounded-xl bg-muted/60 px-4 py-3 text-end">
          <p className="text-xs text-muted-foreground">{t('shifts.cash.amount')}</p>
          <p className="text-3xl font-bold tabular-nums" dir="ltr">
            {currency(value)}
          </p>
        </div>
        <NumPad value={amount} onChange={setAmount} keyboard={open} />
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('shifts.cash.reason')}</p>
          <div className="flex flex-wrap gap-2">
            {reasons.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={cn(
                  'min-h-12 rounded-xl border px-4 text-sm font-medium transition',
                  reason === r ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                )}
              >
                {t(`ops.cashReason.${r}`)}
              </button>
            ))}
          </div>
          {reason === 'other' && (
            <Input
              autoFocus
              value={other}
              maxLength={80}
              onChange={(e) => setOther(e.target.value)}
              placeholder={t('shifts.cash.otherPlaceholder')}
              className="h-12"
            />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" size="xl" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            size="xl"
            disabled={!valid}
            loading={move.isPending}
            onClick={() =>
              move.mutate(
                { type, amount: value, reason: finalReason },
                {
                  onSuccess: () => {
                    toast.success(t(`shifts.cash.done.${type}`, { amount: currency(value) }))
                    reset()
                    onOpenChange(false)
                  },
                },
              )
            }
          >
            {t(`shifts.cash.submit.${type}`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
