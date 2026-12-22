import { getRouteApi, useNavigate } from '@tanstack/react-router'
import {
  BadgeCheck,
  Banknote,
  FileDown,
  FileText,
  Pencil,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { BlockSkeleton, useBranchNames } from '@/features/employees/components/people-shared'
import { printService } from '@/features/receipts/lib/print-service'
import { useRestaurantProfile } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import {
  useApproveRun,
  useDeleteRun,
  usePatchPayrollLine,
  usePayrollRun,
  usePayRun,
  useRecalculateRun,
} from '../api/use-payroll'
import { buildSif, downloadText } from '../lib/wps'
import type { PaidFrom, PayrollLine, PayrollRun, PayrollStatus } from '../schemas/payroll.schema'
import { Payslip } from './payslip'

const routeApi = getRouteApi('/_app/payroll/runs/$runId')
export const RUN_STATUS_VARIANT: Record<PayrollStatus, 'muted' | 'info' | 'success'> = {
  draft: 'muted',
  approved: 'info',
  paid: 'success',
}

export function PayrollRunPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const go = useNavigate()
  const { runId } = routeApi.useParams()
  const run = usePayrollRun(runId)
  const profile = useRestaurantProfile()
  const { branchName } = useBranchNames()
  const approve = useApproveRun()
  const recalc = useRecalculateRun()
  const remove = useDeleteRun()
  const [editing, setEditing] = useState<PayrollLine | null>(null)
  const [payOpen, setPayOpen] = useState(false)
  const [wpsOpen, setWpsOpen] = useState(false)

  if (run.isError) return <ErrorState error={run.error} onRetry={() => void run.refetch()} />
  if (!run.data)
    return (
      <div className="space-y-4">
        <BlockSkeleton rows={2} />
        <BlockSkeleton rows={8} />
      </div>
    )
  const r = run.data
  const draft = r.status === 'draft'
  const company = (lang: 'en' | 'ar') =>
    profile.data ? (lang === 'ar' ? profile.data.nameAr : profile.data.nameEn) : 'Apex Aora'

  const printSlips = (lines: PayrollLine[], lang: 'en' | 'ar') =>
    void printService.print({
      paper: 'a4',
      content: (
        <div>
          {lines.map((line) => (
            <Payslip
              key={line.employeeId}
              run={r}
              line={line}
              lang={lang}
              company={company(lang)}
              jobTitle={t(`hr.jobTitles.${line.jobTitle}`, { lng: lang })}
            />
          ))}
        </div>
      ),
    })

  const periodLabel = new Intl.DateTimeFormat(locale.lang === 'ar' ? 'ar-AE' : 'en-AE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${r.period}-01T00:00:00Z`))

  return (
    <>
      <PageHeader
        title={`${t('hr.payroll.run')} ${r.number}`}
        description={`${periodLabel} · ${r.branchId ? branchName(r.branchId) : t('hr.common.allBranches')}`}
        breadcrumbs={[
          { label: t('nav.groups.people') },
          { label: t('nav.payroll'), to: '/payroll' },
          { label: r.number },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={RUN_STATUS_VARIANT[r.status]} dot>
              {t(`hr.payroll.status.${r.status}`)}
            </Badge>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Printer />
                  {t('hr.payroll.payslipsAll')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => printSlips(r.lines, 'en')}>
                  <FileText /> {t('hr.payroll.printEnglish')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => printSlips(r.lines, 'ar')}>
                  <FileText /> {t('hr.payroll.printArabic')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {r.status !== 'draft' && (
              <Button variant="outline" onClick={() => setWpsOpen(true)}>
                <FileDown />
                {t('hr.wps.export')}
              </Button>
            )}
            {draft && (
              <>
                <Can permission="payroll.edit">
                  <Button
                    variant="outline"
                    loading={recalc.isPending}
                    onClick={() => recalc.mutate(r.id)}
                  >
                    <RefreshCw />
                    {t('hr.payroll.recalculate')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('common.delete')}
                    onClick={async () => {
                      const ok = await confirm({
                        title: t('hr.payroll.deleteTitle', { number: r.number }),
                        confirmLabel: t('common.delete'),
                        destructive: true,
                      })
                      if (ok) remove.mutate(r.id, { onSuccess: () => void go({ to: '/payroll' }) })
                    }}
                  >
                    <Trash2 />
                  </Button>
                </Can>
                <Can permission="payroll.approve">
                  <Button
                    loading={approve.isPending}
                    onClick={async () => {
                      const ok = await confirm({
                        title: t('hr.payroll.approveTitle'),
                        description: t('hr.payroll.approveDescription', {
                          net: locale.currency(r.totals.net),
                        }),
                        confirmLabel: t('hr.payroll.approve'),
                      })
                      if (ok) approve.mutate(r.id)
                    }}
                  >
                    <BadgeCheck />
                    {t('hr.payroll.approve')}
                  </Button>
                </Can>
              </>
            )}
            {r.status === 'approved' && (
              <Can permission="payroll.approve">
                <Button onClick={() => setPayOpen(true)}>
                  <Banknote />
                  {t('hr.payroll.markPaid')}
                </Button>
              </Can>
            )}
          </div>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard label={t('hr.payroll.employees')} value={r.totals.employees} />
        <StatCard label={t('hr.payroll.gross')} value={locale.currency(r.totals.gross)} />
        <StatCard label={t('hr.payroll.overtime')} value={locale.currency(r.totals.overtime)} />
        <StatCard label={t('hr.payroll.deductions')} value={locale.currency(r.totals.deductions)} />
        <StatCard label={t('hr.payroll.net')} value={locale.currency(r.totals.net)} />
      </div>
      {r.totals.tips === 0 && (
        <p className="mb-4 text-xs text-muted-foreground">{t('hr.payroll.noTipsNote')}</p>
      )}

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="p-2 text-start">{t('hr.common.employee')}</th>
                <th className="p-2 text-end">{t('hr.salary.basic')}</th>
                <th className="p-2 text-end">{t('hr.payroll.allowances')}</th>
                <th className="p-2 text-end">{t('hr.payroll.overtime')}</th>
                <th className="p-2 text-end">{t('hr.payroll.tips')}</th>
                <th className="p-2 text-end">{t('hr.payroll.gross')}</th>
                <th className="p-2 text-end">{t('hr.payroll.deductions')}</th>
                <th className="p-2 text-end">{t('hr.payroll.net')}</th>
                <th className="p-2">
                  <span className="sr-only">{t('common.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {r.lines.map((l) => {
                const allowances =
                  l.allowances.housing +
                  l.allowances.transport +
                  l.allowances.food +
                  l.allowances.other
                return (
                  <tr key={l.employeeId} className="border-t">
                    <td className="p-2">
                      <div className="font-medium">{l.employeeName}</div>
                      <div className="text-xs text-muted-foreground">
                        {l.employeeCode} · {t(`hr.jobTitles.${l.jobTitle}`)}
                        {l.absentDays > 0 &&
                          ` · ${t('hr.payroll.absentDays', { count: l.absentDays })}`}
                      </div>
                      {l.note && (
                        <div className="text-xs italic text-muted-foreground">{l.note}</div>
                      )}
                    </td>
                    <td className="num p-2 text-end">{locale.currency(l.basic)}</td>
                    <td className="num p-2 text-end">{locale.currency(allowances)}</td>
                    <td className="num p-2 text-end">
                      {l.overtime ? locale.currency(l.overtime) : '—'}
                      {l.overtimeHours > 0 && (
                        <div className="text-[11px] text-muted-foreground">
                          {t('hr.payroll.hours', { count: l.overtimeHours })}
                        </div>
                      )}
                    </td>
                    <td className="num p-2 text-end">{l.tips ? locale.currency(l.tips) : '—'}</td>
                    <td className="num p-2 text-end">{locale.currency(l.gross)}</td>
                    <td
                      className={cn(
                        'num p-2 text-end',
                        l.totalDeductions > 0 && 'text-destructive',
                      )}
                      title={Object.entries(l.deductions)
                        .filter(([, v]) => v > 0)
                        .map(([k, v]) => `${t(`hr.payroll.deduction.${k}`)}: ${locale.currency(v)}`)
                        .join('\n')}
                    >
                      {l.totalDeductions ? `−${locale.currency(l.totalDeductions)}` : '—'}
                    </td>
                    <td className="num p-2 text-end font-semibold">{locale.currency(l.net)}</td>
                    <td className="p-2 text-end">
                      <div className="flex justify-end gap-1">
                        {draft && (
                          <Can permission="payroll.edit">
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={t('hr.payroll.adjust')}
                              onClick={() => setEditing(l)}
                            >
                              <Pencil />
                            </Button>
                          </Can>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={t('hr.payroll.payslip')}
                            >
                              <Printer />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => printSlips([l], 'en')}>
                              {t('hr.payroll.printEnglish')}
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => printSlips([l], 'ar')}>
                              {t('hr.payroll.printArabic')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot className="border-t-2 bg-muted/30 font-semibold">
              <tr>
                <td className="p-2">{t('hr.payroll.totals')}</td>
                <td className="num p-2 text-end">{locale.currency(r.totals.basic)}</td>
                <td className="num p-2 text-end">{locale.currency(r.totals.allowances)}</td>
                <td className="num p-2 text-end">{locale.currency(r.totals.overtime)}</td>
                <td className="num p-2 text-end">{locale.currency(r.totals.tips)}</td>
                <td className="num p-2 text-end">{locale.currency(r.totals.gross)}</td>
                <td className="num p-2 text-end">−{locale.currency(r.totals.deductions)}</td>
                <td className="num p-2 text-end">{locale.currency(r.totals.net)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">
        {t('hr.payroll.audit', {
          created: `${r.createdBy.name} · ${locale.dateTime(r.createdAt)}`,
        })}
        {r.approvedBy &&
          ` · ${t('hr.payroll.approvedBy', { name: r.approvedBy.name, at: locale.dateTime(r.approvedAt!) })}`}
        {r.paidAt &&
          ` · ${t('hr.payroll.paidAt', { at: locale.dateTime(r.paidAt), via: t(`hr.payroll.paidFrom.${r.paidFrom}`) })}`}
      </p>

      <LineDialog run={r} line={editing} onClose={() => setEditing(null)} />
      <PayDialog run={r} open={payOpen} onOpenChange={setPayOpen} />
      <WpsDialog run={r} open={wpsOpen} onOpenChange={setWpsOpen} />
    </>
  )
}

function LineDialog({
  run,
  line,
  onClose,
}: {
  run: PayrollRun
  line: PayrollLine | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const patch = usePatchPayrollLine()
  const ids = { penalty: useId(), other: useId(), note: useId() }
  const [penalty, setPenalty] = useState('0')
  const [other, setOther] = useState('0')
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!line) return
    setPenalty(String(line.deductions.penalty))
    setOther(String(line.deductions.other))
    setNote(line.note)
  }, [line])
  return (
    <Dialog open={line !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('hr.payroll.adjustTitle')}</DialogTitle>
          <DialogDescription>
            {line &&
              `${line.employeeName} · ${t('hr.payroll.gross')} ${locale.currency(line.gross)}`}
          </DialogDescription>
        </DialogHeader>
        {line && (
          <ul className="space-y-1 rounded-md bg-muted p-3 text-sm">
            {(['absence', 'late', 'advance'] as const).map((k) => (
              <li key={k} className="flex justify-between">
                <span>{t(`hr.payroll.deduction.${k}`)}</span>
                <span className="num">{locale.currency(line.deductions[k])}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor={ids.penalty}>{t('hr.payroll.deduction.penalty')}</Label>
            <Input
              id={ids.penalty}
              type="number"
              min={0}
              step="10"
              value={penalty}
              onChange={(e) => setPenalty(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.other}>{t('hr.payroll.deduction.other')}</Label>
            <Input
              id={ids.other}
              type="number"
              min={0}
              step="10"
              value={other}
              onChange={(e) => setOther(e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor={ids.note}>{t('hr.leaves.note')}</Label>
          <Textarea id={ids.note} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={patch.isPending}
            onClick={() =>
              line &&
              patch.mutate(
                {
                  id: run.id,
                  employeeId: line.employeeId,
                  patch: {
                    penalty: Math.max(0, Number(penalty) || 0),
                    other: Math.max(0, Number(other) || 0),
                    note,
                  },
                },
                { onSuccess: onClose },
              )
            }
          >
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PayDialog({
  run,
  open,
  onOpenChange,
}: {
  run: PayrollRun
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const pay = usePayRun()
  const [from, setFrom] = useState<PaidFrom>('bank')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('hr.payroll.markPaid')}</DialogTitle>
          <DialogDescription>
            {t('hr.payroll.payDescription', { net: locale.currency(run.totals.net) })}
          </DialogDescription>
        </DialogHeader>
        <RadioGroup
          value={from}
          onValueChange={(v) => setFrom(v as PaidFrom)}
          className="grid grid-cols-2 gap-3"
        >
          {(['bank', 'cash'] as const).map((v) => (
            <RadioCard key={v} value={v}>
              {t(`hr.payroll.paidFrom.${v}`)}
            </RadioCard>
          ))}
        </RadioGroup>
        <p className="text-xs text-muted-foreground">{t('hr.payroll.payNote')}</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={pay.isPending}
            onClick={() =>
              pay.mutate({ id: run.id, paidFrom: from }, { onSuccess: () => onOpenChange(false) })
            }
          >
            {t('hr.payroll.confirmPaid')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function WpsDialog({
  run,
  open,
  onOpenChange,
}: {
  run: PayrollRun
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ids = { employer: useId(), routing: useId() }
  const [employerId, setEmployerId] = useState('1000000123456')
  const [routingCode, setRoutingCode] = useState('803320101')
  const preview = buildSif(run, { employerId, routingCode })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('hr.wps.title')}</DialogTitle>
          <DialogDescription>{t('hr.wps.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={ids.employer}>{t('hr.wps.employerId')}</Label>
            <Input
              id={ids.employer}
              dir="ltr"
              value={employerId}
              onChange={(e) => setEmployerId(e.target.value.replace(/\D/g, '').slice(0, 13))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.routing}>{t('hr.wps.routingCode')}</Label>
            <Input
              id={ids.routing}
              dir="ltr"
              value={routingCode}
              onChange={(e) => setRoutingCode(e.target.value.replace(/\D/g, '').slice(0, 9))}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <span>{t('hr.wps.records', { count: preview.employees })}</span>
          <span className="num">{locale.currency(preview.total)}</span>
          {preview.skipped > 0 && (
            <span className="text-warning">{t('hr.wps.skipped', { count: preview.skipped })}</span>
          )}
        </div>
        <pre
          className="max-h-48 overflow-auto rounded-md bg-muted p-3 text-[11px] leading-relaxed"
          dir="ltr"
        >
          {preview.content.split('\r\n').slice(0, 6).join('\n')}
          {preview.employees > 5 ? '\n…' : ''}
        </pre>
        <p role="note" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs">
          {t('hr.wps.bankNote')}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.close')}
          </Button>
          <Button
            disabled={employerId.length !== 13 || routingCode.length !== 9}
            onClick={() => {
              const file = buildSif(run, { employerId, routingCode })
              downloadText(file.content, file.fileName)
            }}
          >
            <FileDown />
            {t('hr.wps.download')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
