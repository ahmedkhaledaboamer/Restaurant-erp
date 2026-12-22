import { ArrowLeft, ArrowRight } from 'lucide-react'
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
import { PinPad } from '@/features/auth/components/pin-pad'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { useOpenShift } from '../api/use-shifts'
import { type CashCount, countTotal } from '../schemas/shift.schema'
import { DenominationCounter } from './denomination-counter'

/** Open a shift: count the opening float, then confirm with your own PIN. */
export function OpenShiftDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { currency, isRtl } = useLocale()
  const [step, setStep] = useState<'count' | 'pin'>('count')
  const [count, setCount] = useState<CashCount>({})
  const [errorKey, setErrorKey] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const openShift = useOpenShift()
  const Back = isRtl ? ArrowRight : ArrowLeft

  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) {
      setStep('count')
      setError(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('shifts.open.title')}</DialogTitle>
          <DialogDescription>
            {step === 'count'
              ? t('shifts.open.countDescription')
              : t('shifts.open.pinDescription', { amount: currency(countTotal(count)) })}
          </DialogDescription>
        </DialogHeader>
        {step === 'count' ? (
          <>
            <DenominationCounter value={count} onChange={setCount} />
            <DialogFooter>
              <Button variant="outline" size="xl" onClick={() => close(false)}>
                {t('common.cancel')}
              </Button>
              <Button size="xl" onClick={() => setStep('pin')} data-testid="open-shift-next">
                {t('shifts.open.continue')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <PinPad
              minLength={4}
              maxLength={6}
              loading={openShift.isPending}
              errorKey={errorKey}
              error={error}
              onComplete={(pin) =>
                openShift.mutate(
                  { pin, openingCount: count },
                  {
                    onSuccess: () => {
                      toast.success(t('shifts.open.success'))
                      setCount({})
                      close(false)
                    },
                    onError: (e) => {
                      setError(getErrorMessage(e))
                      setErrorKey((k) => k + 1)
                    },
                  },
                )
              }
            />
            <Button variant="ghost" onClick={() => setStep('count')}>
              <Back />
              {t('shifts.open.backToCount')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
