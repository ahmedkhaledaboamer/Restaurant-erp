import { Printer } from 'lucide-react'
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
import { Textarea } from '@/components/ui/textarea'
import { useOpsSettings } from '@/features/orders/api/use-ops'
import { usePrintPreview } from '@/features/receipts/components/print-preview-dialog'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { useCloseShift, useShiftReport } from '../api/use-shifts'
import { type CashCount, countTotal, type ShiftReport } from '../schemas/shift.schema'
import { DenominationCounter } from './denomination-counter'
import { DifferenceBadge, ShiftReportPaper, ShiftReportView } from './shift-report'

/**
 * Close the shift: blind count of the drawer → expected vs counted (shortage/over highlighted)
 * → a manager PIN when the difference is over the threshold → Z report.
 */
export function CloseShiftDialog({
  shiftId,
  open,
  onOpenChange,
}: {
  shiftId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const [count, setCount] = useState<CashCount>({})
  const [note, setNote] = useState('')
  const [step, setStep] = useState<'count' | 'review'>('count')
  const [zReport, setZReport] = useState<ShiftReport | null>(null)
  const x = useShiftReport(open ? shiftId : null)
  const settings = useOpsSettings()
  const close = useCloseShift(shiftId)
  const print = usePrintPreview()

  const counted = countTotal(count)
  const expected = x.data?.cash.expected ?? 0
  const difference = Math.round((counted - expected) * 100) / 100
  const threshold = settings.data?.shiftDifferenceThreshold ?? 20
  const needsManager = Math.abs(difference) > threshold

  const finish = (o: boolean) => {
    onOpenChange(o)
    if (!o) {
      setStep('count')
      setCount({})
      setNote('')
      setZReport(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={finish}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {zReport ? t('shifts.close.doneTitle') : t('shifts.close.title')}
          </DialogTitle>
          <DialogDescription>
            {zReport
              ? t('shifts.close.doneDescription')
              : step === 'count'
                ? t('shifts.close.countDescription')
                : t('shifts.close.reviewDescription')}
          </DialogDescription>
        </DialogHeader>

        {zReport ? (
          <>
            <ShiftReportView report={zReport} />
            <DialogFooter>
              <Button
                variant="outline"
                size="xl"
                onClick={() =>
                  print.open({
                    kind: 'report',
                    title: t('shifts.report.kind.Z'),
                    render: (language) => <ShiftReportPaper report={zReport} language={language} />,
                  })
                }
              >
                <Printer />
                {t('shifts.report.print')}
              </Button>
              <Button size="xl" onClick={() => finish(false)}>
                {t('common.done')}
              </Button>
            </DialogFooter>
          </>
        ) : step === 'count' ? (
          <>
            <DenominationCounter value={count} onChange={setCount} />
            <DialogFooter>
              <Button variant="outline" size="xl" onClick={() => finish(false)}>
                {t('common.cancel')}
              </Button>
              <Button size="xl" onClick={() => setStep('review')} disabled={!x.data}>
                {t('shifts.close.review')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-muted/60 p-4">
                <p className="text-xs text-muted-foreground">{t('shifts.report.expected')}</p>
                <p className="text-2xl font-bold tabular-nums">{currency(expected)}</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-4">
                <p className="text-xs text-muted-foreground">{t('shifts.report.counted')}</p>
                <p className="text-2xl font-bold tabular-nums">{currency(counted)}</p>
              </div>
              <div
                className={cn(
                  'rounded-xl p-4',
                  difference < 0
                    ? 'bg-destructive/10 text-destructive'
                    : difference > 0
                      ? 'bg-warning/10 text-warning'
                      : 'bg-success/10 text-success',
                )}
              >
                <p className="text-xs">{t('shifts.report.difference')}</p>
                <p className="text-2xl font-bold tabular-nums" data-testid="close-difference">
                  {difference > 0 ? '+' : ''}
                  {currency(difference)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DifferenceBadge difference={difference} />
              {needsManager && (
                <span className="text-sm text-muted-foreground">
                  {t('shifts.close.needsManager', { amount: currency(threshold) })}
                </span>
              )}
            </div>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              placeholder={t('shifts.close.notePlaceholder')}
            />
            <DialogFooter>
              <Button variant="outline" size="xl" onClick={() => setStep('count')}>
                {t('shifts.close.recount')}
              </Button>
              <Button
                size="xl"
                variant={needsManager ? 'destructive' : 'default'}
                loading={close.isPending}
                onClick={() =>
                  close.mutate(
                    { closingCount: count, note },
                    {
                      onSuccess: (report) => {
                        toast.success(t('shifts.close.success'))
                        setZReport(report)
                      },
                    },
                  )
                }
              >
                {t('shifts.close.submit')}
              </Button>
            </DialogFooter>
          </>
        )}
        {print.dialog}
      </DialogContent>
    </Dialog>
  )
}
