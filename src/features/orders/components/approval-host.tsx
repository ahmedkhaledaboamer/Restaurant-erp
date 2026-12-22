import { useMutation } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { PinPad } from '@/features/auth/components/pin-pad'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { opsApi } from '@/services/api'
import { useApprovalPrompt } from '../lib/approval'

/** The manager-PIN dialog behind `withApproval()` / `requestApproval()` (mounted once). */
export function ApprovalHost() {
  const prompt = useApprovalPrompt()
  // Remount per prompt so the PIN and errors start empty
  return prompt ? <ApprovalDialog key={prompt.id} /> : null
}

function ApprovalDialog() {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const prompt = useApprovalPrompt()
  const [errorKey, setErrorKey] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const approve = useMutation({
    mutationFn: (pin: string) => opsApi.approve({ pin, action: prompt!.action }),
    onSuccess: (approval) => prompt?.resolve(approval.id),
    onError: (e) => {
      setError(getErrorMessage(e))
      setErrorKey((k) => k + 1)
    },
  })

  if (!prompt) return null
  const difference = prompt.details?.difference
  return (
    <Dialog open onOpenChange={(open) => !open && prompt.resolve(null)}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="items-center text-center">
          <span className="mb-1 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <ShieldCheck className="size-6" />
          </span>
          <DialogTitle className="pe-0">{t('ops.approval.title')}</DialogTitle>
          <DialogDescription>
            {t(`ops.approval.actions.${prompt.action}`)}
            {typeof difference === 'number' && (
              <span className="mt-1 block font-medium text-destructive">
                {t('shifts.close.difference')}: {currency(difference)}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        <PinPad
          minLength={4}
          maxLength={6}
          onComplete={(pin) => {
            setError(null)
            approve.mutate(pin)
          }}
          loading={approve.isPending}
          errorKey={errorKey}
          error={error}
        />
        <p className="text-center text-xs text-muted-foreground">{t('ops.approval.hint')}</p>
      </DialogContent>
    </Dialog>
  )
}
