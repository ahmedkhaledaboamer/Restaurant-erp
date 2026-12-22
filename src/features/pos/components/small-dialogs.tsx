import { Ban, PackageCheck, Plus, Star, StarOff } from 'lucide-react'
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
import { Kbd } from '@/components/ui/kbd'
import type { MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import { CANCEL_REASONS } from '@/features/orders/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { usePos } from './pos-context'

/** Cancel the order: a reason, and a manager PIN when something already went to the kitchen. */
export function CancelOrderDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { saved, actions, newOrder } = usePos()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const sent = saved?.items.some((i) => i.round > 0 && i.kitchenStatus !== 'voided') ?? false

  const submit = async () => {
    if (!saved) {
      newOrder()
      onClose()
      return
    }
    setBusy(true)
    try {
      await actions.cancel(saved.id, reason, sent)
      newOrder()
      onClose()
    } catch {
      /* toasted */
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {saved ? t('pos.cancel.title', { number: saved.number }) : t('pos.cancel.clearTitle')}
          </DialogTitle>
          <DialogDescription>
            {saved
              ? sent
                ? t('pos.cancel.sentHint')
                : t('pos.cancel.hint')
              : t('pos.cancel.clearHint')}
          </DialogDescription>
        </DialogHeader>
        {saved && (
          <div className="grid grid-cols-2 gap-2">
            {CANCEL_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={cn(
                  'min-h-12 rounded-xl border px-3 text-sm font-medium',
                  reason === r
                    ? 'border-destructive bg-destructive/10 text-destructive'
                    : 'bg-card',
                )}
              >
                {t(`ops.cancelReason.${r}`)}
              </button>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" size="xl" onClick={onClose}>
            {t('common.back')}
          </Button>
          <Button
            variant="destructive"
            size="xl"
            disabled={Boolean(saved) && !reason}
            loading={busy}
            onClick={() => void submit()}
            data-testid="cancel-confirm"
          >
            {saved ? t('pos.cancel.submit') : t('pos.cancel.clear')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Long-press on a tile: add with options, quick key, 86 / back in stock. */
export function TileMenuDialog({
  item,
  isFavorite,
  onToggleFavorite,
  onAddWithOptions,
  onClose,
}: {
  item: MenuItem
  isFavorite: boolean
  onToggleFavorite: () => void
  onAddWithOptions: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const { actions } = usePos()
  const canEightySix = usePermission(['pos.soldOut', 'menu.edit'], 'any')
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{localized(item)}</DialogTitle>
          <DialogDescription>
            #{item.code} · {currency(item.price)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Button
            variant="outline"
            size="xl"
            className="justify-start"
            disabled={!item.isAvailable}
            onClick={() => {
              onAddWithOptions()
            }}
          >
            <Plus />
            {t('pos.tile.addWithNote')}
          </Button>
          <Button
            variant="outline"
            size="xl"
            className="justify-start"
            onClick={() => {
              onToggleFavorite()
              onClose()
            }}
          >
            {isFavorite ? <StarOff /> : <Star />}
            {t(isFavorite ? 'pos.tile.unfavorite' : 'pos.tile.favorite')}
          </Button>
          {canEightySix && (
            <Button
              variant={item.isAvailable ? 'destructive' : 'default'}
              size="xl"
              className="justify-start"
              loading={actions.availability.isPending}
              onClick={() =>
                actions.availability.mutate(
                  { itemId: item.id, isAvailable: !item.isAvailable },
                  { onSuccess: onClose },
                )
              }
              data-testid="tile-86"
            >
              {item.isAvailable ? <Ban /> : <PackageCheck />}
              {t(item.isAvailable ? 'pos.tile.soldOut' : 'pos.tile.backOn')}
            </Button>
          )}
        </div>
        {canEightySix && (
          <p className="text-xs text-muted-foreground">{t('pos.tile.soldOutHint')}</p>
        )}
      </DialogContent>
    </Dialog>
  )
}

export const POS_SHORTCUTS: [string, string][] = [
  ['F1', 'pos.shortcuts.help'],
  ['F2 /', 'pos.shortcuts.search'],
  ['F3', 'pos.shortcuts.newOrder'],
  ['F4', 'pos.shortcuts.send'],
  ['F6', 'pos.shortcuts.hold'],
  ['F7', 'pos.shortcuts.recall'],
  ['F8', 'pos.shortcuts.discount'],
  ['F9', 'pos.shortcuts.pay'],
  ['F10', 'pos.shortcuts.bill'],
  ['Alt+1…4', 'pos.shortcuts.type'],
  ['+ / −', 'pos.shortcuts.quantity'],
  ['Delete', 'pos.shortcuts.remove'],
  ['Enter', 'pos.shortcuts.addFirst'],
  ['Esc', 'pos.shortcuts.escape'],
]

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('pos.shortcuts.title')}</DialogTitle>
          <DialogDescription>{t('pos.shortcuts.description')}</DialogDescription>
        </DialogHeader>
        <dl className="divide-y text-sm">
          {POS_SHORTCUTS.map(([keys, label]) => (
            <div key={keys} className="flex items-center justify-between gap-3 py-2">
              <dt>{t(label)}</dt>
              <dd dir="ltr">
                <Kbd>{keys}</Kbd>
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
