import { Link } from '@tanstack/react-router'
import { BellRing, ChevronRight, Lock, ReceiptText, UtensilsCrossed } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ResponsiveSheet } from '@/components/storefront/responsive-sheet'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { OrderStatus } from '@/features/order-tracking/schemas/order.schema'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import { useTableRequest } from '../api/use-menu'
import { useRequestCooldown } from '../hooks/use-request-cooldown'
import type { PublicTable, TableRequestType } from '../schemas/menu.schema'

/** Dine-in extras: the locked table, "Call waiter", "Request bill" and the running bill. */
export function TableBar({ table, className }: { table: PublicTable; className?: string }) {
  const { t } = useTranslation()
  const { localized, currency } = useLocale()
  const [billOpen, setBillOpen] = useState(false)
  const rounds = table.session?.rounds ?? []

  return (
    <div className={cn('rounded-2xl border bg-card p-3 shadow-soft sm:p-4', className)}>
      <div className="flex items-center gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <UtensilsCrossed className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-semibold">
            {t('shop.table.title', { number: table.number })}
            <Lock className="size-3.5 text-muted-foreground" aria-label={t('shop.table.locked')} />
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {t('shop.table.subtitle', { branch: localized(table.branch) })}
          </p>
        </div>
        {rounds.length > 0 && (
          <button
            type="button"
            onClick={() => setBillOpen(true)}
            className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-end text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <span>
              <span className="block text-xs text-muted-foreground">
                {t('shop.table.runningBill')}
              </span>
              <span className="font-semibold tabular-nums">{currency(table.session!.total)}</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground rtl:rotate-180" aria-hidden />
          </button>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <TableRequestButton token={table.token} type="waiter" />
        <TableRequestButton token={table.token} type="bill" />
      </div>
      <RunningBillSheet table={table} open={billOpen} onOpenChange={setBillOpen} />
    </div>
  )
}

function TableRequestButton({ token, type }: { token: string; type: TableRequestType }) {
  const { t } = useTranslation()
  const request = useTableRequest(token)
  const { remaining, start } = useRequestCooldown(`${token}:${type}`)
  const Icon = type === 'waiter' ? BellRing : ReceiptText

  const send = () =>
    request.mutate(type, {
      onSuccess: (result) => {
        start(result.cooldownSeconds)
        toast.success(t(`shop.table.sent.${type}`), {
          description: t('shop.table.sentDescription'),
        })
      },
      onError: (error) => {
        if (isApiError(error) && error.code === 'REQUEST_COOLDOWN') {
          const retryAfter = Number(error.details?.retryAfter ?? 30)
          start(retryAfter)
          toast.info(t('shop.table.cooldown', { count: retryAfter }))
          return
        }
        toast.error(getErrorMessage(error))
      },
    })

  return (
    <Button
      variant={type === 'waiter' ? 'soft' : 'outline'}
      className="h-11 rounded-xl"
      onClick={send}
      loading={request.isPending}
      disabled={remaining > 0}
      aria-live="polite"
    >
      {!request.isPending && <Icon aria-hidden />}
      {remaining > 0
        ? t('shop.table.waitSeconds', { count: remaining })
        : t(`shop.table.action.${type}`)}
    </Button>
  )
}

const STATUS_VARIANT: Partial<Record<OrderStatus, 'info' | 'warning' | 'success'>> = {
  received: 'info',
  preparing: 'warning',
  served: 'success',
}

function RunningBillSheet({
  table,
  open,
  onOpenChange,
}: {
  table: PublicTable
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { currency, clock } = useLocale()
  const session = table.session
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('shop.table.billTitle', { number: table.number })}
      description={t('shop.table.billDescription')}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">{t('shop.table.billTotal')}</p>
            <p className="text-lg font-bold tabular-nums">{currency(session?.total ?? 0)}</p>
          </div>
          <TableRequestButton token={table.token} type="bill" />
        </div>
      }
    >
      <ol className="mt-4 space-y-2">
        {session?.rounds.map((round, i) => (
          <li key={round.orderId}>
            <Link
              to="/order/$orderId"
              params={{ orderId: round.orderId }}
              className="flex min-h-14 items-center gap-3 rounded-xl border p-3 transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {t('shop.table.round', { number: round.number })}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {clock(round.createdAt)} · {t('shop.common.items', { count: round.itemCount })}
                </span>
              </span>
              <Badge variant={STATUS_VARIANT[round.status as OrderStatus] ?? 'muted'} dot>
                {t(`shop.status.${round.status as OrderStatus}`)}
              </Badge>
              <span className="w-24 text-end font-semibold tabular-nums">
                {currency(round.total)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {session?.billRequestedAt && (
        <p className="mt-4 rounded-xl bg-success/10 p-3 text-sm text-success">
          {t('shop.table.billRequestedAt', { time: clock(session.billRequestedAt) })}
        </p>
      )}
    </ResponsiveSheet>
  )
}
