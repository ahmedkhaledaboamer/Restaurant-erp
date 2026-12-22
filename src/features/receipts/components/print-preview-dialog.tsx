import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { type ReactElement, useState } from 'react'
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
import { Skeleton } from '@/components/ui/skeleton'
import { useOpsMenu } from '@/features/orders/api/use-ops'
import { useRuntimeConfig } from '@/features/settings/api/use-system-config'
import type { Order } from '@/features/orders/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { ensureLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { ReceiptLanguage } from '../lib/receipt-text'
import { printService } from '../lib/print-service'
import { Kot } from './kot'
import { Receipt } from './receipt'

export type PrintDoc =
  | { kind: 'receipt'; order: Order; reprint?: boolean }
  | { kind: 'kot'; order: Order; round: number }
  | { kind: 'report'; title: string; render: (language: ReceiptLanguage) => ReactElement }

const LANGUAGES: ReceiptLanguage[] = ['both', 'en', 'ar']

/** Loads the English and Arabic strings (bilingual receipts need both). */
function useBothLanguages() {
  return useQuery({
    queryKey: ['i18n', 'both'],
    queryFn: async () => {
      await Promise.all([ensureLanguage('en'), ensureLanguage('ar')])
      return true
    },
    staleTime: Infinity,
  })
}

/** Preview of a receipt, KOT or report on 80 mm paper, with the language choice and Print. */
export function PrintPreviewDialog({
  doc,
  onClose,
}: {
  doc: PrintDoc | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { lang } = useLocale()
  const menu = useOpsMenu()
  const languages = useBothLanguages()
  const layout = useRuntimeConfig().data?.receipt
  const [language, setLanguage] = useState<ReceiptLanguage | null>(null)
  const chosen: ReceiptLanguage =
    language ?? (doc?.kind === 'receipt' ? (layout?.defaultLanguage ?? 'both') : lang)

  const render = (l: ReceiptLanguage): ReactElement | null => {
    if (!doc) return null
    if (doc.kind === 'report') return doc.render(l)
    if (doc.kind === 'kot') return <Kot order={doc.order} round={doc.round} language={l} />
    if (!menu.data) return null
    return (
      <Receipt
        order={doc.order}
        menu={menu.data}
        language={l}
        reprint={doc.reprint}
        layout={layout}
      />
    )
  }
  const ready = languages.isSuccess && (doc?.kind !== 'receipt' || menu.isSuccess)
  const title =
    doc?.kind === 'report'
      ? doc.title
      : doc?.kind === 'kot'
        ? t('receipts.preview.kot', { number: doc.order.number })
        : doc
          ? t('receipts.preview.receipt', { number: doc.order.number })
          : ''

  return (
    <Dialog open={Boolean(doc)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md gap-3 p-0 sm:max-w-md">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('receipts.preview.description')}</DialogDescription>
        </DialogHeader>
        <div
          className="flex gap-1 px-6"
          role="radiogroup"
          aria-label={t('receipts.preview.language')}
        >
          {LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={chosen === l}
              onClick={() => setLanguage(l)}
              className={cn(
                'h-10 flex-1 rounded-lg border text-sm font-medium transition',
                chosen === l
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`receipts.preview.languages.${l}`)}
            </button>
          ))}
        </div>
        <div className="max-h-[60dvh] overflow-y-auto bg-muted/60 px-4 py-4">
          <div
            className="mx-auto w-fit rounded-sm bg-white shadow-elevated"
            data-testid="print-preview"
          >
            {ready ? (
              render(chosen)
            ) : (
              <div className="w-[72mm] space-y-2 p-4">
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-40 w-full" />
              </div>
            )}
          </div>
        </div>
        <DialogFooter className="px-6 pb-6">
          <Button variant="outline" size="lg" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button
            size="lg"
            disabled={!ready}
            onClick={() => {
              const content = render(chosen)
              if (content) void printService.print({ content })
            }}
          >
            <Printer />
            {t('receipts.preview.print')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** `const print = usePrintPreview(); print.open({kind: 'receipt', order}); {print.dialog}` */
export function usePrintPreview() {
  const [doc, setDoc] = useState<PrintDoc | null>(null)
  return {
    open: setDoc,
    dialog: <PrintPreviewDialog doc={doc} onClose={() => setDoc(null)} />,
  }
}
