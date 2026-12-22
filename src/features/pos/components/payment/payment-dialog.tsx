import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Mail,
  MessageCircle,
  Printer,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
import { Skeleton } from '@/components/ui/skeleton'
import {
  changeFor,
  quickCashOptions,
  splitEvenly,
  toAed,
  toFils,
} from '@/features/cart/lib/pricing'
import { useOrder } from '@/features/orders/api/use-ops'
import { NumPad, Stepper } from '@/features/orders/components/num-pad'
import { itemsShare, seatShares, unpaidQuantities } from '@/features/orders/lib/order-totals'
import type { OrderListRow } from '@/features/orders/schemas/ops.schema'
import type { TenderInput } from '@/features/orders/schemas/order.schema'
import { usePrintPreview } from '@/features/receipts/components/print-preview-dialog'
import { useRuntimeConfig } from '@/features/settings/api/use-system-config'
import { useLocale } from '@/hooks/use-locale'
import { network } from '@/lib/network'
import { cn } from '@/lib/utils'
import { newKey } from '../../lib/pos-state'
import { usePos } from '../pos-context'

type SplitMode = 'full' | 'equal' | 'items' | 'seats'

const sum = (values: number[]) => toAed(values.reduce((s, v) => s + toFils(v), 0))

/**
 * Take payment: quick cash with change, card on the (mock) terminal, split payment
 * (cash + card), split bill (equally, by items, by seat) and tips.
 */
export function PaymentDialog({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const { currency, localized } = useLocale()
  const { actions, newOrder } = usePos()
  const query = useOrder(orderId)
  const [result, setResult] = useState<{ order: OrderListRow; change: number } | null>(null)
  const order = result?.order ?? query.data

  const [mode, setMode] = useState<SplitMode>('full')
  const [people, setPeople] = useState(2)
  const [equalBase, setEqualBase] = useState<number | null>(null)
  const [partsPaid, setPartsPaid] = useState(0)
  const [picks, setPicks] = useState<Record<string, number>>({})
  const [seat, setSeat] = useState<number | null>(null)
  const [tenders, setTenders] = useState<TenderInput[]>([])
  const [chosenMethod, setMethod] = useState<'cash' | 'card'>('cash')
  // Settings → Channels & payments: which tenders the till offers and the tip buttons
  const channels = useRuntimeConfig().data?.channels
  const posMethods = useMemo(() => {
    const enabled = (['cash', 'card'] as const).filter((m) => channels?.payments[m] ?? true)
    return enabled.length > 0 ? enabled : (['cash', 'card'] as const)
  }, [channels])
  const method = posMethods.includes(chosenMethod) ? chosenMethod : posMethods[0]
  const tipPresets = channels?.tipPresets ?? [5, 10, 15]
  const [entry, setEntry] = useState('')
  const [tipRate, setTipRate] = useState<number | 'custom' | null>(null)
  const [customTip, setCustomTip] = useState('')
  const [processing, setProcessing] = useState(false)
  const lastChange = useRef(0)

  const due = order?.totals.due ?? 0
  const seats = useMemo(() => (order ? seatShares(order) : []), [order])
  const unpaid = useMemo(() => (order ? unpaidQuantities(order) : []), [order])

  // What this part of the bill costs, and which items it settles
  const part = useMemo((): {
    amount: number
    label: string | null
    items: TenderInput['items']
  } => {
    if (!order) return { amount: 0, label: null, items: null }
    if (mode === 'equal') {
      const shares = splitEvenly(equalBase ?? due, people)
      const isLast = partsPaid >= people - 1
      return {
        amount: isLast ? due : Math.min(due, shares[partsPaid] ?? due),
        label: t('pos.pay.guestOf', { index: partsPaid + 1, count: people }),
        items: null,
      }
    }
    if (mode === 'items') {
      const list = Object.entries(picks)
        .filter(([, q]) => q > 0)
        .map(([itemId, quantity]) => ({ itemId, quantity }))
      return {
        amount: itemsShare(order, list),
        label: t('pos.pay.byItems'),
        items: list.length ? list : null,
      }
    }
    if (mode === 'seats') {
      const share = seats.find((s) => s.seat === seat)
      return share
        ? {
            amount: share.amount,
            label: t('pos.pay.seatLabel', { seat: share.seat }),
            items: share.items,
          }
        : { amount: 0, label: null, items: null }
    }
    return { amount: due, label: null, items: null }
  }, [order, mode, equalBase, due, people, partsPaid, picks, seats, seat, t])

  const tendered = sum(tenders.map((x) => x.amount))
  const remaining = toAed(Math.max(0, toFils(part.amount) - toFils(tendered)))
  const tip =
    tipRate === 'custom'
      ? Number(customTip) || 0
      : tipRate
        ? toAed(Math.round((toFils(part.amount) * tipRate) / 100))
        : 0
  const entryValue = Number(entry) || 0
  const change = method === 'cash' ? changeFor(remaining, entryValue) : 0

  // Submit the part as soon as the tenders cover it
  const submitting = actions.pay.isPending
  useEffect(() => {
    if (!order || tenders.length === 0 || remaining > 0 || submitting) return
    const request = { clientId: newKey('pay_'), tenders }
    lastChange.current = sum(
      tenders.map((x) =>
        x.method === 'cash' ? Math.max(0, toAed(toFils(x.tendered) - toFils(x.amount))) : 0,
      ),
    )
    actions.pay.mutate(
      { orderId: order.id, request },
      {
        onSuccess: (saved) => {
          setTenders([])
          setEntry('')
          setTipRate(null)
          setCustomTip('')
          if (saved.totals.due > 0) {
            setPartsPaid((n) => n + 1)
            setPicks({})
            setSeat(null)
            toast.success(t('pos.pay.partPaid', { due: currency(saved.totals.due) }))
          } else {
            setResult({ order: saved, change: lastChange.current })
          }
        },
      },
    )
    // Only a change of tenders (or of the amount still due) submits; the callbacks are stable enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenders, remaining])

  const addTender = (
    tender: Omit<TenderInput, 'splitLabel' | 'items' | 'tip'> & { tip?: number },
  ) => {
    if (tender.amount <= 0) return
    setTenders((list) => [
      ...list,
      { tip: tip, splitLabel: part.label, items: part.items, ...tender },
    ])
    setTipRate(null)
    setCustomTip('')
    setEntry('')
  }

  const payCash = (given: number) => {
    const amount = Math.min(given, remaining)
    addTender({ method: 'cash', amount, tendered: given, cardLast4: null })
  }

  const chargeCard = () => {
    const amount = Math.min(entryValue || remaining, remaining)
    if (amount <= 0) return
    setProcessing(true)
    // Mock terminal: only the last 4 digits ever reach the app
    setTimeout(
      () => {
        setProcessing(false)
        addTender({
          method: 'card',
          amount,
          tendered: amount,
          cardLast4: String(1000 + Math.floor(Math.random() * 9000)),
        })
        toast.success(t('pos.pay.cardApproved'))
      },
      network.isOnline() ? 1400 : 600,
    )
  }

  const chooseMode = (next: SplitMode) => {
    if (tenders.length) return
    setMode(next)
    setEqualBase(next === 'equal' ? due : null)
    setPartsPaid(0)
    setPicks({})
    setSeat(null)
  }

  if (result)
    return (
      <PaymentSuccess
        order={result.order}
        change={result.change}
        onClose={onClose}
        onNewOrder={() => {
          newOrder()
          onClose()
        }}
      />
    )

  return (
    <Dialog open onOpenChange={(o) => !o && !submitting && !processing && onClose()}>
      <DialogContent
        className="flex max-h-[calc(100dvh-1rem)] max-w-5xl flex-col gap-0 p-0"
        data-testid="payment-dialog"
      >
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>
            {order ? t('pos.pay.title', { number: order.number }) : t('pos.pay.titleShort')}
          </DialogTitle>
          <DialogDescription>{t('pos.pay.description')}</DialogDescription>
        </DialogHeader>
        {!order ? (
          <div className="grid gap-4 p-6 md:grid-cols-2">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[1fr_1.1fr]">
            {/* Left: what is being paid */}
            <div className="space-y-4 border-b p-5 md:border-b-0 md:border-e">
              <div className="rounded-2xl bg-primary/10 p-4">
                <p className="text-sm text-muted-foreground">{t('pos.pay.totalDue')}</p>
                <p className="text-4xl font-bold tabular-nums text-primary" data-testid="pay-due">
                  {currency(due)}
                </p>
                {order.totals.paid > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {t('pos.pay.alreadyPaid', { amount: currency(order.totals.paid) })}
                  </p>
                )}
              </div>

              <div
                className="grid grid-cols-4 gap-1.5"
                role="radiogroup"
                aria-label={t('pos.pay.split')}
              >
                {(['full', 'equal', 'items', 'seats'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    disabled={tenders.length > 0 || (m === 'seats' && seats.length === 0)}
                    onClick={() => chooseMode(m)}
                    className={cn(
                      'min-h-12 rounded-xl border px-1 text-xs font-semibold transition disabled:opacity-40 sm:text-sm',
                      mode === m ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                    )}
                  >
                    {t(`pos.pay.modes.${m}`)}
                  </button>
                ))}
              </div>

              {mode === 'equal' && (
                <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Users className="size-4" />
                    {t('pos.pay.people')}
                  </span>
                  <Stepper
                    value={people}
                    min={2}
                    max={20}
                    disabled={partsPaid > 0 || tenders.length > 0}
                    onChange={(n) => {
                      setPeople(n)
                      setEqualBase(due)
                    }}
                    label={t('pos.pay.people')}
                  />
                </div>
              )}
              {mode === 'items' && (
                <ul className="max-h-64 space-y-1.5 overflow-y-auto">
                  {unpaid.map(({ item, quantity }) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border px-3 py-1.5"
                    >
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="font-medium">{localized(item)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {t('pos.pay.unpaidQty', { count: quantity })}
                        </span>
                      </span>
                      <Stepper
                        value={picks[item.id] ?? 0}
                        min={0}
                        max={quantity}
                        disabled={tenders.length > 0}
                        onChange={(q) => setPicks((p) => ({ ...p, [item.id]: q }))}
                        label={localized(item)}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {mode === 'seats' && (
                <div className="grid grid-cols-2 gap-2">
                  {seats.map((s) => (
                    <button
                      key={String(s.seat)}
                      type="button"
                      disabled={tenders.length > 0}
                      onClick={() => setSeat(s.seat)}
                      className={cn(
                        'flex min-h-14 flex-col items-start justify-center rounded-xl border px-3',
                        seat === s.seat ? 'border-primary bg-primary/10' : 'bg-card',
                      )}
                    >
                      <span className="text-sm font-semibold">
                        {t('pos.pay.seatLabel', { seat: s.seat })}
                      </span>
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {currency(s.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1.5 rounded-xl bg-muted/50 p-3 text-sm">
                <div className="flex justify-between font-semibold">
                  <span>{part.label ?? t('pos.pay.thisPayment')}</span>
                  <span className="tabular-nums" data-testid="pay-part">
                    {currency(part.amount)}
                  </span>
                </div>
                {tenders.map((x, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 text-muted-foreground"
                  >
                    <span>
                      {t(`ops.method.${x.method}`)}
                      {x.cardLast4 ? ` ••••${x.cardLast4}` : ''}
                      {x.tip > 0 ? ` · ${t('pos.pay.tip')} ${currency(x.tip)}` : ''}
                    </span>
                    <span className="flex items-center gap-1 tabular-nums">
                      {currency(x.amount)}
                      {!submitting && (
                        <button
                          type="button"
                          className="grid size-9 place-items-center rounded-lg hover:bg-accent"
                          onClick={() => setTenders((l) => l.filter((_, k) => k !== i))}
                          aria-label={t('pos.pay.removeTender')}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t pt-1.5 text-base font-bold">
                  <span>{t('pos.pay.remaining')}</span>
                  <span className="tabular-nums" data-testid="pay-remaining">
                    {currency(remaining)}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: how it is paid */}
            <div className="relative space-y-3 p-5">
              <div
                className={cn('grid gap-2', posMethods.length > 1 && 'grid-cols-2')}
                role="radiogroup"
                aria-label={t('pos.pay.method')}
              >
                {posMethods.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={method === m}
                    onClick={() => {
                      setMethod(m)
                      setEntry('')
                    }}
                    className={cn(
                      'flex h-14 items-center justify-center gap-2 rounded-xl border text-base font-semibold',
                      method === m ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                    )}
                    data-testid={`pay-method-${m}`}
                  >
                    {m === 'cash' ? (
                      <Banknote className="size-5" />
                    ) : (
                      <CreditCard className="size-5" />
                    )}
                    {t(`ops.method.${m}`)}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="me-1 text-sm text-muted-foreground">{t('pos.pay.tip')}</span>
                {[null, ...tipPresets].map((rate) => (
                  <button
                    key={String(rate)}
                    type="button"
                    onClick={() => setTipRate(rate)}
                    className={cn(
                      'h-10 min-w-12 rounded-lg border px-2 text-sm font-medium',
                      tipRate === rate ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                    )}
                  >
                    {rate == null ? t('pos.pay.noTip') : `${rate}%`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTipRate('custom')}
                  className={cn(
                    'h-10 rounded-lg border px-2 text-sm font-medium',
                    tipRate === 'custom' ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
                  )}
                >
                  {t('pos.pay.customTip')}
                </button>
                {tipRate === 'custom' && (
                  <Input
                    inputMode="decimal"
                    value={customTip}
                    onChange={(e) => setCustomTip(e.target.value.replace(/[^\d.]/g, ''))}
                    className="h-10 w-24"
                    aria-label={t('pos.pay.customTip')}
                  />
                )}
                {tip > 0 && (
                  <span className="text-sm font-semibold text-success">+{currency(tip)}</span>
                )}
              </div>

              <div className="flex items-end justify-between rounded-xl bg-muted/60 px-4 py-2">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {method === 'cash' ? t('pos.pay.cashGiven') : t('pos.pay.chargeAmount')}
                  </p>
                  <p className="text-3xl font-bold tabular-nums" dir="ltr">
                    {currency(entryValue || (method === 'card' ? remaining : 0))}
                  </p>
                </div>
                {method === 'cash' && change > 0 && (
                  <div className="text-end">
                    <p className="text-xs text-muted-foreground">{t('pos.pay.change')}</p>
                    <p
                      className="text-2xl font-bold tabular-nums text-success"
                      data-testid="pay-change"
                    >
                      {currency(change)}
                    </p>
                  </div>
                )}
              </div>

              {method === 'cash' && remaining > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {quickCashOptions(remaining, 5).map((amount, i) => (
                    <Button
                      key={amount}
                      variant={i === 0 ? 'default' : 'outline'}
                      className="h-12 px-1 tabular-nums"
                      onClick={() => payCash(amount)}
                      disabled={submitting}
                      data-testid={i === 0 ? 'pay-exact' : 'pay-quick'}
                    >
                      {i === 0 ? t('pos.pay.exact') : currency(amount).replace('.00', '')}
                    </Button>
                  ))}
                </div>
              )}

              <NumPad value={entry} onChange={setEntry} keyboard={!processing} />

              {method === 'cash' ? (
                <Button
                  size="xl"
                  className="h-14 w-full text-base"
                  disabled={entryValue <= 0 || remaining <= 0 || submitting}
                  loading={submitting}
                  onClick={() => payCash(entryValue)}
                  data-testid="pay-cash-submit"
                >
                  {entryValue >= remaining
                    ? t('pos.pay.takeCash', { amount: currency(entryValue) })
                    : t('pos.pay.addPartialCash', { amount: currency(entryValue) })}
                </Button>
              ) : (
                <Button
                  size="xl"
                  className="h-14 w-full text-base"
                  disabled={remaining <= 0 || submitting}
                  loading={submitting}
                  onClick={chargeCard}
                  data-testid="pay-card-submit"
                >
                  <CreditCard />
                  {t('pos.pay.chargeCard', {
                    amount: currency(Math.min(entryValue || remaining, remaining)),
                  })}
                </Button>
              )}
              {actions.pay.isError && tenders.length > 0 && !submitting && (
                <Button
                  variant="outline"
                  className="h-12 w-full"
                  onClick={() => setTenders((l) => [...l])}
                >
                  <RotateCcw />
                  {t('pos.pay.retry')}
                </Button>
              )}

              {processing && (
                <div
                  className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-popover/95 backdrop-blur-sm"
                  role="status"
                  data-testid="card-processing"
                >
                  <Loader2 className="size-12 animate-spin text-primary" />
                  <p className="text-xl font-semibold">{t('pos.pay.processing')}</p>
                  <p className="text-sm text-muted-foreground">{t('pos.pay.tapCard')}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function PaymentSuccess({
  order,
  change,
  onClose,
  onNewOrder,
}: {
  order: OrderListRow
  change: number
  onClose: () => void
  onNewOrder: () => void
}) {
  const { t } = useTranslation()
  const { currency } = useLocale()
  const print = usePrintPreview()
  const [send, setSend] = useState<null | 'whatsapp' | 'email'>(null)
  const [to, setTo] = useState(order.customer?.phone ?? '')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !send && !(e.target as HTMLElement).closest('input')) {
        e.preventDefault()
        onNewOrder()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNewOrder, send])

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md text-center" data-testid="payment-success">
        <DialogHeader className="items-center">
          <span className="grid size-16 place-items-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="size-9" />
          </span>
          <DialogTitle className="pe-0 text-2xl">{t('pos.pay.successTitle')}</DialogTitle>
          <DialogDescription>
            {t('pos.pay.successDescription', {
              number: order.number,
              total: currency(order.totals.total),
            })}
          </DialogDescription>
        </DialogHeader>
        {change > 0 && (
          <div className="rounded-2xl bg-success/10 p-4">
            <p className="text-sm text-muted-foreground">{t('pos.pay.changeDue')}</p>
            <p className="text-4xl font-bold tabular-nums text-success">{currency(change)}</p>
          </div>
        )}
        {send ? (
          <div className="space-y-2 text-start">
            <Input
              autoFocus
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-12"
              inputMode={send === 'email' ? 'email' : 'tel'}
              placeholder={send === 'email' ? 'name@example.com' : '+9715XXXXXXXX'}
              aria-label={t(`pos.pay.sendTo.${send}`)}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="xl" onClick={() => setSend(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                size="xl"
                disabled={to.trim().length < 5}
                onClick={() => {
                  toast.success(t(`pos.pay.sent.${send}`, { to: to.trim() }))
                  setSend(null)
                }}
              >
                {t('pos.pay.send')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Button
              variant="outline"
              className="h-16 flex-col gap-1"
              onClick={() => print.open({ kind: 'receipt', order })}
              data-testid="success-print"
            >
              <Printer />
              {t('pos.pay.print')}
            </Button>
            <Button
              variant="outline"
              className="h-16 flex-col gap-1"
              onClick={() => {
                setTo(order.customer?.phone ?? '')
                setSend('whatsapp')
              }}
            >
              <MessageCircle />
              {t('pos.pay.whatsapp')}
            </Button>
            <Button
              variant="outline"
              className="h-16 flex-col gap-1"
              onClick={() => {
                setTo('')
                setSend('email')
              }}
            >
              <Mail />
              {t('pos.pay.email')}
            </Button>
          </div>
        )}
        <DialogFooter className="sm:justify-center">
          <Button
            size="xl"
            className="h-14 w-full text-base"
            onClick={onNewOrder}
            data-testid="success-new-order"
          >
            {t('pos.pay.newOrder')}
          </Button>
        </DialogFooter>
        {print.dialog}
      </DialogContent>
    </Dialog>
  )
}
