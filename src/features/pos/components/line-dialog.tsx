import { AlertTriangle, Ban, Check, Percent, Settings2, Trash2 } from 'lucide-react'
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
import { Switch } from '@/components/ui/switch'
import { KitchenStatusBadge } from '@/features/orders/components/order-badges'
import { Stepper } from '@/features/orders/components/num-pad'
import { reasonLabel } from '@/features/orders/lib/labels'
import { VOID_REASONS } from '@/features/orders/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { usePos } from './pos-context'

/** Every action on one line: quantity, note/allergy, seat, course, discount, remove or void. */
export function LineDialog({ itemKey, onClose }: { itemKey: string; onClose: () => void }) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const { order, state, dispatch, saved, actions, openDialog } = usePos()
  const item = order.items.find((i) => i.id === itemKey)
  const draft = state.lines.find((l) => l.key === itemKey)
  const [note, setNote] = useState(item?.note ?? '')
  const [allergy, setAllergy] = useState(item?.allergy ?? false)
  const [voidMode, setVoidMode] = useState(false)
  const [voidQty, setVoidQty] = useState(1)
  const [reason, setReason] = useState<string>('')
  const [busy, setBusy] = useState(false)

  if (!item) return null
  const sent = item.round > 0
  const voided = item.kitchenStatus === 'voided'
  const guests = Math.max(1, state.setup.guests)

  const patch = async (p: { quantity?: number; seat?: number | null; course?: number | null }) => {
    if (draft) dispatch({ type: 'update', key: draft.key, patch: p })
    else if (saved) await actions.updateItem(saved.id, item.id, p)
  }
  const saveNote = async () => {
    if (note === item.note && allergy === item.allergy) return
    if (draft) dispatch({ type: 'update', key: draft.key, patch: { note: note.trim(), allergy } })
    else if (saved && !sent)
      await actions.updateItem(saved.id, item.id, { note: note.trim(), allergy })
  }
  const remove = async () => {
    if (draft) dispatch({ type: 'remove', key: draft.key })
    else if (saved) await actions.removeItem(saved.id, item.id)
    onClose()
  }
  const doVoid = async () => {
    if (!saved) return
    setBusy(true)
    try {
      await actions.voidItem(saved.id, item.id, voidQty, reason)
      onClose()
    } catch {
      /* cancelled PIN, or a server error that is already toasted */
    } finally {
      setBusy(false)
    }
  }

  const chip = (active: boolean) =>
    cn(
      'grid h-12 min-w-12 place-items-center rounded-xl border px-3 text-sm font-medium transition',
      active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
    )

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {item.quantity}× {localized(item)}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            {currency(item.unitPrice)} {t('pos.line.each')}
            {sent && <KitchenStatusBadge status={item.kitchenStatus} />}
            {voided && item.voidReason && (
              <span className="text-destructive">
                {reasonLabel('voidReason', item.voidReason)} · {item.voidedBy?.name}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {voidMode ? (
          <div className="space-y-4">
            {item.quantity > 1 && (
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{t('pos.void.quantity')}</span>
                <Stepper
                  value={voidQty}
                  onChange={setVoidQty}
                  max={item.quantity}
                  label={t('pos.void.quantity')}
                />
              </div>
            )}
            <div>
              <p className="mb-2 text-sm font-medium">{t('pos.void.reason')}</p>
              <div className="grid grid-cols-2 gap-2">
                {VOID_REASONS.map((r) => (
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
                    {t(`ops.voidReason.${r}`)}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t('pos.void.hint')}</p>
            <DialogFooter>
              <Button variant="outline" size="xl" onClick={() => setVoidMode(false)}>
                {t('common.back')}
              </Button>
              <Button
                variant="destructive"
                size="xl"
                disabled={!reason}
                loading={busy}
                onClick={() => void doVoid()}
                data-testid="void-confirm"
              >
                <Ban />
                {t('pos.void.submit', { count: voidQty })}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            {!sent && !voided && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">{t('pos.line.quantity')}</span>
                <Stepper
                  value={item.quantity}
                  onChange={(q) => void patch({ quantity: q })}
                  label={t('pos.line.quantity')}
                />
              </div>
            )}
            {!sent && !voided && (
              <div className="space-y-2">
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={() => void saveNote()}
                  maxLength={140}
                  placeholder={t('pos.line.notePlaceholder')}
                  className="h-12"
                  aria-label={t('pos.line.note')}
                />
                <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <AlertTriangle className="size-4 text-destructive" />
                    {t('pos.line.allergy')}
                  </span>
                  <Switch checked={allergy} onCheckedChange={setAllergy} />
                </label>
              </div>
            )}
            {state.setup.type === 'dine_in' && !voided && (
              <>
                <div>
                  <p className="mb-2 text-sm font-medium">{t('pos.panel.seat')}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={chip(item.seat == null)}
                      onClick={() => void patch({ seat: null })}
                    >
                      {t('pos.panel.shared')}
                    </button>
                    {Array.from({ length: Math.min(12, guests) }, (_, i) => i + 1).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={chip(item.seat === s)}
                        onClick={() => void patch({ seat: s })}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium">{t('pos.panel.course')}</p>
                  <div className="flex flex-wrap gap-2">
                    {[null, 1, 2, 3].map((c) => (
                      <button
                        key={String(c)}
                        type="button"
                        className={chip(item.course === c)}
                        onClick={() => void patch({ course: c })}
                      >
                        {c ?? '—'}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            {!voided && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="xl"
                  onClick={() => {
                    void saveNote()
                    openDialog({
                      kind: 'discount',
                      target: draft ? { lineKey: draft.key } : { itemId: item.id },
                    })
                  }}
                >
                  <Percent />
                  {t('pos.line.discount')}
                </Button>
                {draft ? (
                  <Button
                    variant="outline"
                    size="xl"
                    onClick={() =>
                      openDialog({ kind: 'modifier', itemId: draft.itemId, lineKey: draft.key })
                    }
                  >
                    <Settings2 />
                    {t('pos.line.editOptions')}
                  </Button>
                ) : sent ? (
                  <Button
                    variant="outline"
                    size="xl"
                    disabled={item.kitchenStatus === 'served'}
                    onClick={() =>
                      saved && void actions.itemStatus(saved.id, item.id, 'served').then(onClose)
                    }
                  >
                    <Check />
                    {t('pos.line.markServed')}
                  </Button>
                ) : (
                  <span />
                )}
              </div>
            )}
            <DialogFooter className="sm:justify-between">
              {!voided &&
                (sent ? (
                  <Button
                    variant="destructive"
                    size="xl"
                    onClick={() => setVoidMode(true)}
                    data-testid="line-void"
                  >
                    <Ban />
                    {t('pos.line.void')}
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    size="xl"
                    onClick={() => void remove()}
                    data-testid="line-remove"
                  >
                    <Trash2 />
                    {t('pos.line.remove')}
                  </Button>
                ))}
              <Button
                size="xl"
                onClick={async () => {
                  await saveNote()
                  onClose()
                }}
              >
                {t('common.done')}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
