import { Check, Copy, KeyRound } from 'lucide-react'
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

/** Shows a freshly generated PIN exactly once. */
export function ResetPinDialog({
  result,
  onClose,
}: {
  result: { name: string; pin: string } | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.pin)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error(t('errors.clipboard'))
    }
  }

  return (
    <Dialog open={Boolean(result)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="items-center text-center">
          <div className="mb-2 grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
            <KeyRound className="size-5" />
          </div>
          <DialogTitle>{t('users.resetPin.doneTitle')}</DialogTitle>
          <DialogDescription>
            {t('users.resetPin.doneDescription', { name: result?.name })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center gap-2" dir="ltr">
          {result?.pin.split('').map((d, i) => (
            <span
              key={i}
              className="grid h-14 w-12 place-items-center rounded-xl border bg-muted/50 font-mono text-2xl font-semibold"
            >
              {d}
            </span>
          ))}
        </div>
        <DialogFooter className="sm:justify-center">
          <Button variant="outline" onClick={() => void copy()}>
            {copied ? <Check className="text-success" /> : <Copy />}
            {copied ? t('common.copied') : t('common.copy')}
          </Button>
          <Button onClick={onClose}>{t('common.done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
