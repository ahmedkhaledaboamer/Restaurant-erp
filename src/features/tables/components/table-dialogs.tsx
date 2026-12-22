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
import { Stepper } from '@/features/orders/components/num-pad'
import type { OrderListRow } from '@/features/orders/schemas/ops.schema'
import { useLocale } from '@/hooks/use-locale'
import { useTableActions } from '../api/use-tables'
import type { TableView } from '../schemas/table.schema'
import { TablePicker } from './table-picker'

interface Props {
  table: TableView
  onClose: () => void
  onDone: () => void
}

/** Move the table's order to a free table. */
export function MoveTableDialog({ table, onClose, onDone }: Props) {
  const { t } = useTranslation()
  const { move } = useTableActions()
  const [target, setTarget] = useState<TableView | null>(null)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('tables.move.title', { number: table.number })}</DialogTitle>
          <DialogDescription>{t('tables.move.description')}</DialogDescription>
        </DialogHeader>
        <TablePicker
          value={target?.id}
          onPick={setTarget}
          isDisabled={(tb) => tb.id === table.id || tb.status !== 'available'}
        />
        <DialogFooter>
          <Button variant="outline" size="xl" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            size="xl"
            disabled={!target}
            loading={move.isPending}
            onClick={() =>
              target &&
              move.mutate(
                { orderId: table.orderIds[0]!, toTableId: target.id },
                {
                  onSuccess: () => {
                    toast.success(
                      t('tables.toast.moved', { from: table.number, to: target.number }),
                    )
                    onClose()
                    onDone()
                  },
                },
              )
            }
            data-testid="move-confirm"
          >
            {target ? t('tables.move.submit', { number: target.number }) : t('tables.move.pick')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Bring other occupied tables onto this one (one bill). */
export function MergeTablesDialog({ table, onClose, onDone }: Props) {
  const { t } = useTranslation()
  const { merge } = useTableActions()
  const [picked, setPicked] = useState<TableView[]>([])
  const toggle = (tb: TableView) =>
    setPicked((list) =>
      list.some((x) => x.id === tb.id) ? list.filter((x) => x.id !== tb.id) : [...list, tb],
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('tables.merge.title', { number: table.number })}</DialogTitle>
          <DialogDescription>{t('tables.merge.description')}</DialogDescription>
        </DialogHeader>
        <TablePicker
          multiple
          selected={picked.map((p) => p.id)}
          onPick={toggle}
          isDisabled={(tb) => tb.id === table.id || tb.orderIds.length === 0}
        />
        <DialogFooter>
          <Button variant="outline" size="xl" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            size="xl"
            disabled={picked.length === 0}
            loading={merge.isPending}
            onClick={() =>
              merge.mutate(
                { tableId: table.id, tableIds: picked.map((p) => p.id) },
                {
                  onSuccess: () => {
                    toast.success(t('tables.toast.merged', { number: table.number }))
                    onClose()
                    onDone()
                  },
                },
              )
            }
          >
            {t('tables.merge.submit', { count: picked.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Move some items (and quantities) to another table's bill. */
export function SplitTableDialog({
  table,
  order,
  onClose,
  onDone,
}: Props & { order: OrderListRow }) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const { split } = useTableActions()
  const [step, setStep] = useState<'items' | 'table'>('items')
  const [picks, setPicks] = useState<Record<string, number>>({})
  const [target, setTarget] = useState<TableView | null>(null)
  const items = order.items.filter(
    (i) => i.kitchenStatus !== 'voided' && i.quantity - i.paidQuantity > 0,
  )
  const chosen = Object.entries(picks)
    .filter(([, q]) => q > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }))

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('tables.split.title', { number: table.number })}</DialogTitle>
          <DialogDescription>
            {step === 'items'
              ? t('tables.split.itemsDescription')
              : t('tables.split.tableDescription')}
          </DialogDescription>
        </DialogHeader>
        {step === 'items' ? (
          <ul className="max-h-[50dvh] space-y-1.5 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 rounded-xl border px-3 py-1.5">
                <span className="min-w-0 flex-1 text-sm font-medium">
                  {item.quantity}× {localized(item)}
                </span>
                <Stepper
                  value={picks[item.id] ?? 0}
                  min={0}
                  max={item.quantity - item.paidQuantity}
                  onChange={(q) => setPicks((p) => ({ ...p, [item.id]: q }))}
                  label={localized(item)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <TablePicker
            value={target?.id}
            onPick={setTarget}
            isDisabled={(tb) => tb.id === table.id || tb.status === 'needsCleaning'}
          />
        )}
        <DialogFooter>
          <Button
            variant="outline"
            size="xl"
            onClick={step === 'items' ? onClose : () => setStep('items')}
          >
            {step === 'items' ? t('common.cancel') : t('common.back')}
          </Button>
          {step === 'items' ? (
            <Button size="xl" disabled={chosen.length === 0} onClick={() => setStep('table')}>
              {t('tables.split.next')}
            </Button>
          ) : (
            <Button
              size="xl"
              disabled={!target}
              loading={split.isPending}
              onClick={() =>
                target &&
                split.mutate(
                  { tableId: table.id, orderId: order.id, toTableId: target.id, items: chosen },
                  {
                    onSuccess: () => {
                      toast.success(t('tables.toast.split', { number: target.number }))
                      onClose()
                      onDone()
                    },
                  },
                )
              }
            >
              {target ? t('tables.split.submit', { number: target.number }) : t('tables.move.pick')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
