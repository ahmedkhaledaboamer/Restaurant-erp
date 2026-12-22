import { Link } from '@tanstack/react-router'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  Clock,
  FileText,
  History,
  LockKeyhole,
  Printer,
  Receipt,
  Wallet,
} from 'lucide-react'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { usePrintPreview } from '@/features/receipts/components/print-preview-dialog'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { useCurrentShift, useShiftReport } from '../api/use-shifts'
import { CashMovementDialog } from './cash-movement-dialog'
import { CloseShiftDialog } from './close-shift-dialog'
import { OpenShiftDialog } from './open-shift-dialog'
import { ShiftReportPaper, ShiftReportView } from './shift-report'

function elapsed(from: string, now: Date) {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(from).getTime()) / 60_000))
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

/** Always-visible shift summary in the POS: cashier, since when, orders, running sales. */
export function ShiftBar({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { currency, time } = useLocale()
  const canPay = usePermission('pos.pay')
  const shift = useCurrentShift({ enabled: canPay })
  const now = useNow(30_000)
  const [openDialog, setOpenDialog] = useState<null | 'open' | 'in' | 'out' | 'x' | 'close'>(null)

  if (!canPay) return null
  if (shift.isPending) return <Skeleton className={cn('h-12 w-56 rounded-xl', className)} />

  const current = shift.data
  if (!current)
    return (
      <>
        <Button
          size="xl"
          variant="soft"
          className={cn('h-12', className)}
          onClick={() => setOpenDialog('open')}
          data-testid="open-shift"
        >
          <Wallet />
          {t('shifts.bar.openShift')}
        </Button>
        <OpenShiftDialog
          open={openDialog === 'open'}
          onOpenChange={(o) => setOpenDialog(o ? 'open' : null)}
        />
      </>
    )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              'flex h-12 min-w-0 items-center gap-3 rounded-xl border bg-card px-3 text-start text-sm shadow-soft transition hover:bg-accent',
              className,
            )}
            data-testid="shift-bar"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-success/10 text-success">
              <Wallet className="size-4" />
            </span>
            <span className="hidden min-w-0 flex-col leading-tight xl:flex">
              <span className="truncate font-medium">{current.cashier.name}</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="size-3" />
                {time(current.openedAt)} · {elapsed(current.openedAt, now)}
              </span>
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-xs text-muted-foreground">
                {t('shifts.bar.orders', { count: current.summary.ordersCount })}
              </span>
              <span className="font-semibold tabular-nums">
                {currency(current.summary.collected)}
              </span>
            </span>
            <ChevronDown className="size-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem className="min-h-11" onSelect={() => setOpenDialog('in')}>
            <ArrowDownToLine />
            {t('shifts.bar.cashIn')}
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={() => setOpenDialog('out')}>
            <ArrowUpFromLine />
            {t('shifts.bar.cashOut')}
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={() => setOpenDialog('x')}>
            <FileText />
            {t('shifts.bar.xReport')}
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="min-h-11">
            <Link to="/shifts">
              <History />
              {t('shifts.bar.history')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11" onSelect={() => setOpenDialog('close')}>
            <LockKeyhole />
            {t('shifts.bar.closeShift')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CashMovementDialog
        shiftId={current.id}
        type={openDialog === 'out' ? 'out' : 'in'}
        open={openDialog === 'in' || openDialog === 'out'}
        onOpenChange={(o) => !o && setOpenDialog(null)}
      />
      <XReportDialog
        shiftId={current.id}
        open={openDialog === 'x'}
        onOpenChange={(o) => !o && setOpenDialog(null)}
      />
      <CloseShiftDialog
        shiftId={current.id}
        open={openDialog === 'close'}
        onOpenChange={(o) => !o && setOpenDialog(null)}
      />
    </>
  )
}

/** X (mid-shift) or Z (closed shift) report with Print. */
export function XReportDialog({
  shiftId,
  open,
  onOpenChange,
}: {
  shiftId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const report = useShiftReport(open ? shiftId : null)
  const print = usePrintPreview()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="size-5" />
            {report.data ? t(`shifts.report.kind.${report.data.kind}`) : t('shifts.report.kind.X')}
          </DialogTitle>
          <DialogDescription>{t('shifts.report.description')}</DialogDescription>
        </DialogHeader>
        {report.data ? (
          <ShiftReportView report={report.data} />
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" size="xl" onClick={() => onOpenChange(false)}>
            {t('common.close')}
          </Button>
          <Button
            size="xl"
            disabled={!report.data}
            onClick={() =>
              report.data &&
              print.open({
                kind: 'report',
                title: t(`shifts.report.kind.${report.data.kind}`),
                render: (language) => (
                  <ShiftReportPaper report={report.data!} language={language} />
                ),
              })
            }
          >
            <Printer />
            {t('shifts.report.print')}
          </Button>
        </DialogFooter>
        {print.dialog}
      </DialogContent>
    </Dialog>
  )
}
