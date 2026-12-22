import { PackageX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import type { PricedLine } from '@/features/cart/hooks/use-cart-summary'
import { useLocale } from '@/hooks/use-locale'

export interface UnavailableItem {
  itemId: string
  reason: 'notFound' | 'soldOut' | 'outsideHours' | 'invalidChoices'
}

interface UnavailableItemsDialogProps {
  items: UnavailableItem[]
  lines: PricedLine[]
  onClose: () => void
  /** Removes these cart lines and lets the customer continue */
  onRemove: (lineKeys: string[]) => void
}

/** The server found items that sold out (or left their time window) since they were added. */
export function UnavailableItemsDialog({
  items,
  lines,
  onClose,
  onRemove,
}: UnavailableItemsDialogProps) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const ids = new Set(items.map((i) => i.itemId))
  const affected = lines.filter((l) => ids.has(l.itemId))

  return (
    <AlertDialog open={items.length > 0} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mb-2 grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
            <PackageX className="size-6" aria-hidden />
          </div>
          <AlertDialogTitle>{t('shop.checkout.unavailableTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('shop.checkout.unavailableDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="space-y-2 text-sm">
          {items.map((problem) => {
            const line = lines.find((l) => l.itemId === problem.itemId)
            return (
              <li
                key={problem.itemId}
                className="flex justify-between gap-3 rounded-lg bg-muted px-3 py-2"
              >
                <span className="font-medium">
                  {line?.item ? localized(line.item) : t('shop.cart.missingItem')}
                </span>
                <span className="text-muted-foreground">
                  {t(`shop.checkout.reason.${problem.reason}`)}
                </span>
              </li>
            )
          })}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.back')}</AlertDialogCancel>
          <AlertDialogAction onClick={() => onRemove(affected.map((l) => l.key))}>
            {t('shop.checkout.removeAndContinue')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
