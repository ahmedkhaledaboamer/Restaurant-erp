import { ArrowDownToLine, ArrowUpFromLine, FileText, LockKeyhole, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useOrderEvents } from '@/features/orders/api/use-order-events'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { useCurrentShift, useShifts } from '../api/use-shifts'
import { CashMovementDialog } from './cash-movement-dialog'
import { CloseShiftDialog } from './close-shift-dialog'
import { OpenShiftDialog } from './open-shift-dialog'
import { DifferenceBadge } from './shift-report'
import { XReportDialog } from './shift-bar'

/** Shifts: the current shift with its cash actions, and the shift history with X/Z reports. */
export function ShiftsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('shifts.title'))
  const { currency, dateTime, number } = useLocale()
  const canPay = usePermission('pos.pay')
  const current = useCurrentShift({ enabled: canPay })
  const history = useShifts()
  useOrderEvents()
  const [dialog, setDialog] = useState<null | 'open' | 'in' | 'out' | 'x' | 'close'>(null)
  const [reportId, setReportId] = useState<string | null>(null)
  const shift = current.data
  // Command palette "Open shift"
  useCreateIntent(() => setDialog('open'), canPay && current.isSuccess && !shift)

  return (
    <>
      <PageHeader
        title={t('shifts.title')}
        description={t('shifts.description')}
        actions={
          canPay &&
          !current.isPending &&
          !shift && (
            <Button size="lg" onClick={() => setDialog('open')} data-testid="open-shift">
              <Wallet />
              {t('shifts.bar.openShift')}
            </Button>
          )
        }
      />

      {canPay && (
        <Card className="mb-6 p-5">
          {current.isPending ? (
            <Skeleton className="h-20 w-full" />
          ) : shift ? (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <p className="text-xs text-muted-foreground">{t('shifts.current')}</p>
                  <p className="text-lg font-semibold">
                    {shift.number} · {shift.cashier.name}
                  </p>
                  <p className="text-sm text-muted-foreground">{dateTime(shift.openedAt)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t('shifts.report.orders')}</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {number(shift.summary.ordersCount)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t('shifts.report.collected')}</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {currency(shift.summary.collected)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t('shifts.report.expected')}</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {currency(shift.summary.expectedCash)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="lg" onClick={() => setDialog('in')}>
                  <ArrowDownToLine />
                  {t('shifts.bar.cashIn')}
                </Button>
                <Button variant="outline" size="lg" onClick={() => setDialog('out')}>
                  <ArrowUpFromLine />
                  {t('shifts.bar.cashOut')}
                </Button>
                <Button variant="outline" size="lg" onClick={() => setDialog('x')}>
                  <FileText />
                  {t('shifts.bar.xReport')}
                </Button>
                <Button size="lg" onClick={() => setDialog('close')}>
                  <LockKeyhole />
                  {t('shifts.bar.closeShift')}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('shifts.noShift')}</p>
          )}
        </Card>
      )}

      <h2 className="mb-3 text-base font-semibold">{t('shifts.history')}</h2>
      <Card className="overflow-hidden">
        {history.isError ? (
          <ErrorState error={history.error} onRetry={() => history.refetch()} compact />
        ) : history.isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : history.data.length === 0 ? (
          <EmptyState icon={Wallet} title={t('shifts.empty')} compact />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('shifts.columns.shift')}</TableHead>
                  <TableHead>{t('shifts.columns.cashier')}</TableHead>
                  <TableHead>{t('shifts.columns.opened')}</TableHead>
                  <TableHead>{t('shifts.columns.closed')}</TableHead>
                  <TableHead className="text-end">{t('shifts.columns.collected')}</TableHead>
                  <TableHead className="text-end">{t('shifts.columns.expected')}</TableHead>
                  <TableHead className="text-end">{t('shifts.columns.counted')}</TableHead>
                  <TableHead>{t('shifts.columns.difference')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('common.actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.data.map((s) => (
                  <TableRow key={s.id} className="cursor-pointer" onClick={() => setReportId(s.id)}>
                    <TableCell className="font-medium">
                      {s.number}{' '}
                      {s.status === 'open' && (
                        <Badge variant="success" dot className="ms-1">
                          {t('shifts.status.open')}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{s.cashier.name}</TableCell>
                    <TableCell className="whitespace-nowrap">{dateTime(s.openedAt)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {s.closedAt ? dateTime(s.closedAt) : '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-end tabular-nums">
                      {currency(s.summary.collected)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-end tabular-nums">
                      {currency(s.expectedCash ?? s.summary.expectedCash)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-end tabular-nums">
                      {s.countedCash != null ? currency(s.countedCash) : '—'}
                    </TableCell>
                    <TableCell>
                      <DifferenceBadge difference={s.difference} />
                    </TableCell>
                    <TableCell className="text-end">
                      <Button variant="ghost" size="sm" className="h-10">
                        <FileText />
                        {t(s.status === 'open' ? 'shifts.report.kind.X' : 'shifts.report.kind.Z')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <OpenShiftDialog
        open={dialog === 'open'}
        onOpenChange={(o) => setDialog(o ? 'open' : null)}
      />
      {shift && (
        <>
          <CashMovementDialog
            shiftId={shift.id}
            type={dialog === 'out' ? 'out' : 'in'}
            open={dialog === 'in' || dialog === 'out'}
            onOpenChange={(o) => !o && setDialog(null)}
          />
          <XReportDialog
            shiftId={shift.id}
            open={dialog === 'x'}
            onOpenChange={(o) => !o && setDialog(null)}
          />
          <CloseShiftDialog
            shiftId={shift.id}
            open={dialog === 'close'}
            onOpenChange={(o) => !o && setDialog(null)}
          />
        </>
      )}
      <XReportDialog
        shiftId={reportId ?? ''}
        open={Boolean(reportId)}
        onOpenChange={(o) => !o && setReportId(null)}
      />
    </>
  )
}
