import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  Calculator,
  ChartColumn,
  HandCoins,
  Plus,
  ReceiptText,
  Scale,
  Settings2,
  Star,
  Trash2,
  WalletCards,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { HBarChart } from '@/components/back-office/charts'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import {
  DataTable,
  type FilterDef,
  RowActions,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { employeeKeys } from '@/features/employees/api/use-employees'
import { SelectField, TextAreaField, TextField } from '@/features/employees/components/form-fields'
import {
  BlockSkeleton,
  BranchSelect,
  DateInput,
  EmployeeSelect,
  MonthSwitcher,
  thisMonth,
  todayDubai,
  useBranchNames,
} from '@/features/employees/components/people-shared'
import { addDays, addMonths } from '@/features/scheduling/lib/dates'
import { HrRulesSection } from '@/features/settings/components/hr-rules-section'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { hrApi, isApiError } from '@/services/api'
import {
  useAdvances,
  useCreateAdvance,
  useCreatePayrollRun,
  useDeleteAdvance,
  useHrRules,
  usePayrollRuns,
  useStaffPerformance,
} from '../api/use-payroll'
import { calculateGratuity } from '../lib/gratuity'
import {
  ADVANCE_TYPES,
  type AdvanceFormValues,
  type AdvancePayload,
  advanceFormSchema,
  PAYROLL_STATUSES,
  type PayrollRunSummary,
  type StaffPerformance,
} from '../schemas/payroll.schema'
import { RUN_STATUS_VARIANT } from './payroll-run-page'

const routeApi = getRouteApi('/_app/payroll/')
const TABS = ['runs', 'advances', 'gratuity', 'performance', 'rules'] as const
type Tab = (typeof TABS)[number]
const DEFAULT_SORT: SortingState = [{ id: 'period', desc: true }]

const monthLabel = (period: string, lang: string) =>
  new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-AE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${period}-01T00:00:00Z`))

export function PayrollPage() {
  const { t } = useTranslation()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const can = usePermissions()
  const tab: Tab = (TABS as readonly string[]).includes(String(search.tab))
    ? (search.tab as Tab)
    : 'runs'
  const [newRun, setNewRun] = useState(false)
  const [newAdvance, setNewAdvance] = useState(false)

  return (
    <>
      <PageHeader
        title={t('nav.payroll')}
        description={t('hr.payroll.description')}
        breadcrumbs={[{ label: t('nav.groups.people') }, { label: t('nav.payroll') }]}
        actions={
          tab === 'advances' ? (
            <Can permission="payroll.create">
              <Button onClick={() => setNewAdvance(true)}>
                <Plus />
                {t('hr.advances.new')}
              </Button>
            </Can>
          ) : tab === 'runs' ? (
            <Can permission="payroll.create">
              <Button onClick={() => setNewRun(true)}>
                <Plus />
                {t('hr.payroll.newRun')}
              </Button>
            </Can>
          ) : null
        }
      />
      <Tabs
        value={tab}
        onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}
        className="space-y-4"
      >
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="runs">
            <ReceiptText className="size-4" aria-hidden />
            {t('hr.payroll.tabs.runs')}
          </TabsTrigger>
          <TabsTrigger value="advances">
            <HandCoins className="size-4" aria-hidden />
            {t('hr.payroll.tabs.advances')}
          </TabsTrigger>
          <TabsTrigger value="gratuity">
            <Calculator className="size-4" aria-hidden />
            {t('hr.payroll.tabs.gratuity')}
          </TabsTrigger>
          <TabsTrigger value="performance">
            <ChartColumn className="size-4" aria-hidden />
            {t('hr.payroll.tabs.performance')}
          </TabsTrigger>
          {can('payroll.edit') && (
            <TabsTrigger value="rules">
              <Settings2 className="size-4" aria-hidden />
              {t('hr.payroll.tabs.rules')}
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="runs">{tab === 'runs' && <RunsTab />}</TabsContent>
        <TabsContent value="advances">
          {tab === 'advances' && <AdvancesTab onNew={() => setNewAdvance(true)} />}
        </TabsContent>
        <TabsContent value="gratuity">{tab === 'gratuity' && <GratuityTab />}</TabsContent>
        <TabsContent value="performance">{tab === 'performance' && <PerformanceTab />}</TabsContent>
        <TabsContent value="rules">{tab === 'rules' && <HrRulesSection />}</TabsContent>
      </Tabs>
      <NewRunDialog open={newRun} onOpenChange={setNewRun} />
      <AdvanceDialog open={newAdvance} onOpenChange={setNewAdvance} />
    </>
  )
}

/* ─── Runs ──────────────────────────────────────────────────────────────── */

function RunsTab() {
  const { t } = useTranslation()
  const locale = useLocale()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const go = useNavigate()
  const { branches, branchName } = useBranchNames()
  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('hr.fields.status'),
        type: 'status',
        options: PAYROLL_STATUSES.map((s) => ({
          value: s,
          label: t(`hr.payroll.status.${s}`),
          dotClassName:
            s === 'paid' ? 'bg-success' : s === 'approved' ? 'bg-info' : 'bg-muted-foreground',
        })),
      },
      {
        id: 'branch',
        label: t('hr.common.branch'),
        type: 'select',
        options: [
          { value: 'all', label: t('hr.common.allBranches') },
          ...branches.map((b) => ({ value: b.id, label: locale.localized(b) })),
        ],
      },
    ],
    [t, branches, locale],
  )
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: { ...next, tab: 'runs' }, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const query = usePayrollRuns(toListQuery(state))
  const open = useCallback(
    (r: PayrollRunSummary) => void go({ to: '/payroll/runs/$runId', params: { runId: r.id } }),
    [go],
  )
  const latestPaid = query.data?.data.find((r) => r.status === 'paid')

  const columns = useMemo<ColumnDef<PayrollRunSummary>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('hr.payroll.number'),
        enableHiding: false,
        meta: { label: t('hr.payroll.number') },
        cell: ({ row }) => <span className="num font-medium">{row.original.number}</span>,
      },
      {
        id: 'period',
        accessorKey: 'period',
        header: t('hr.payroll.period'),
        meta: { label: t('hr.payroll.period'), exportValue: (r) => r.period },
        cell: ({ row }) => monthLabel(row.original.period, locale.lang),
      },
      {
        id: 'branch',
        accessorFn: (r) => (r.branchId ? branchName(r.branchId) : t('hr.common.allBranches')),
        header: t('hr.common.branch'),
        enableSorting: false,
        meta: { label: t('hr.common.branch'), filterId: 'branch' },
      },
      {
        id: 'employees',
        accessorFn: (r) => r.totals.employees,
        header: t('hr.payroll.employees'),
        enableSorting: false,
        meta: { label: t('hr.payroll.employees'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.totals.employees}</span>,
      },
      {
        id: 'gross',
        accessorFn: (r) => r.totals.gross,
        header: t('hr.payroll.gross'),
        enableSorting: false,
        meta: { label: t('hr.payroll.gross'), align: 'end' },
        cell: ({ row }) => (
          <span className="num">{locale.currency(row.original.totals.gross)}</span>
        ),
      },
      {
        id: 'net',
        accessorFn: (r) => r.totals.net,
        header: t('hr.payroll.net'),
        meta: { label: t('hr.payroll.net'), align: 'end' },
        cell: ({ row }) => (
          <span className="num font-semibold">{locale.currency(row.original.totals.net)}</span>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('hr.fields.status'),
        meta: {
          label: t('hr.fields.status'),
          filterId: 'status',
          exportValue: (r) => t(`hr.payroll.status.${r.status}`),
        },
        cell: ({ row }) => (
          <Badge variant={RUN_STATUS_VARIANT[row.original.status]} dot>
            {t(`hr.payroll.status.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('hr.payroll.createdAt'),
        meta: { label: t('hr.payroll.createdAt') },
        cell: ({ row }) => (
          <span className="num text-muted-foreground">{locale.date(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => <span className="sr-only">{t('common.actions')}</span>,
        meta: { fixed: true, align: 'end' },
        cell: ({ row }) => (
          <RowActions
            label={t('common.actions')}
            actions={[
              { label: t('hr.common.view'), icon: ReceiptText, onSelect: () => open(row.original) },
            ]}
          />
        ),
      },
    ],
    [t, locale, branchName, open],
  )

  return (
    <div className="space-y-4">
      {latestPaid && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label={t('hr.payroll.lastPaid')}
            value={monthLabel(latestPaid.period, locale.lang)}
            icon={WalletCards}
          />
          <StatCard label={t('hr.payroll.net')} value={locale.currency(latestPaid.totals.net)} />
          <StatCard label={t('hr.payroll.employees')} value={latestPaid.totals.employees} />
        </div>
      )}
      <DataTable
        tableId="payroll-runs"
        ariaLabel={t('hr.payroll.tabs.runs')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('hr.payroll.searchPlaceholder')}
        onRowClick={open}
        defaultHiddenColumns={['createdAt']}
        emptyState={{
          icon: ReceiptText,
          title: t('hr.payroll.emptyTitle'),
          description: t('hr.payroll.emptyDescription'),
        }}
      />
    </div>
  )
}

function NewRunDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const go = useNavigate()
  const create = useCreatePayrollRun()
  const [period, setPeriod] = useState(thisMonth())
  const [branchId, setBranchId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setPeriod(thisMonth())
      setBranchId(null)
      setError(null)
    }
  }, [open])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('hr.payroll.newRun')}</DialogTitle>
          <DialogDescription>{t('hr.payroll.newRunDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t('hr.payroll.period')}</Label>
            <MonthSwitcher value={period} onChange={setPeriod} max={thisMonth()} />
          </div>
          <div className="space-y-2">
            <Label>{t('hr.common.branch')}</Label>
            <BranchSelect value={branchId} onChange={setBranchId} className="w-full" />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {t(error)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={create.isPending}
            onClick={() =>
              create.mutate(
                { period, branchId },
                {
                  onSuccess: (run) => {
                    onOpenChange(false)
                    void go({ to: '/payroll/runs/$runId', params: { runId: run.id } })
                  },
                  onError: (e) => {
                    if (isApiError(e) && e.fieldErrors)
                      setError(Object.values(e.fieldErrors)[0] ?? null)
                  },
                },
              )
            }
          >
            {t('hr.payroll.generate')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Advances & loans ──────────────────────────────────────────────────── */

function AdvancesTab({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const advances = useAdvances()
  const remove = useDeleteAdvance()
  const [showSettled, setShowSettled] = useState(false)
  if (advances.isError)
    return <ErrorState error={advances.error} onRetry={() => void advances.refetch()} />
  if (!advances.data) return <BlockSkeleton rows={6} />
  const all = advances.data
  const active = all.filter((a) => a.status === 'active')
  const list = showSettled ? all : active
  const outstanding = active.reduce((s, a) => s + a.remaining, 0)
  const monthly = active.reduce((s, a) => s + a.instalmentAmount, 0)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('hr.advances.active')} value={active.length} icon={HandCoins} />
        <StatCard label={t('hr.advances.outstanding')} value={locale.currency(outstanding)} />
        <StatCard label={t('hr.advances.monthlyDeduction')} value={locale.currency(monthly)} />
      </div>
      <div className="flex items-center justify-end">
        <Button variant="ghost" size="sm" onClick={() => setShowSettled((v) => !v)}>
          {showSettled ? t('hr.advances.hideSettled') : t('hr.advances.showSettled')}
        </Button>
      </div>
      {list.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title={t('hr.advances.emptyTitle')}
          description={t('hr.advances.emptyDescription')}
          action={
            <Can permission="payroll.create">
              <Button onClick={onNew}>
                <Plus />
                {t('hr.advances.new')}
              </Button>
            </Can>
          }
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="p-3 text-start">{t('hr.common.employee')}</th>
                  <th className="p-3 text-start">{t('hr.advances.type')}</th>
                  <th className="p-3 text-end">{t('hr.advances.amount')}</th>
                  <th className="p-3 text-start">{t('hr.advances.instalments')}</th>
                  <th className="p-3 text-end">{t('hr.advances.remaining')}</th>
                  <th className="p-3 text-start">{t('hr.fields.status')}</th>
                  <th className="p-3">
                    <span className="sr-only">{t('common.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="p-3">
                      <div className="font-medium">{a.employeeName}</div>
                      <div className="text-xs text-muted-foreground">{a.reason}</div>
                    </td>
                    <td className="p-3">{t(`hr.advances.types.${a.type}`)}</td>
                    <td className="num p-3 text-end">{locale.currency(a.amount)}</td>
                    <td className="min-w-48 p-3">
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="num">
                          {t('hr.advances.progress', {
                            paid: a.paidInstalments,
                            total: a.instalments,
                          })}
                        </span>
                        <span className="num text-muted-foreground">
                          {t('hr.advances.perMonth', {
                            amount: locale.currency(a.instalmentAmount),
                          })}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={a.instalments}
                        aria-valuenow={a.paidInstalments}
                        aria-label={t('hr.advances.instalments')}
                        className="h-1.5 overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${(a.paidInstalments / a.instalments) * 100}%` }}
                        />
                      </div>
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {t('hr.advances.startsFrom', {
                          month: monthLabel(a.startPeriod, locale.lang),
                        })}
                      </div>
                    </td>
                    <td className="num p-3 text-end font-medium">{locale.currency(a.remaining)}</td>
                    <td className="p-3">
                      <Badge variant={a.status === 'active' ? 'warning' : 'success'} dot>
                        {t(`hr.advances.status.${a.status}`)}
                      </Badge>
                    </td>
                    <td className="p-3 text-end">
                      {a.paidInstalments === 0 && (
                        <Can permission="payroll.edit">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t('common.delete')}
                            onClick={async () => {
                              const ok = await confirm({
                                title: t('hr.advances.deleteTitle', { name: a.employeeName }),
                                confirmLabel: t('common.delete'),
                                destructive: true,
                              })
                              if (ok) remove.mutate(a.id)
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </Can>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

const nextMonth = () => addMonths(thisMonth(), 1)

function AdvanceDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const create = useCreateAdvance()
  const form = useForm<AdvanceFormValues, unknown, AdvancePayload>({
    resolver: zodResolver(advanceFormSchema),
    defaultValues: {
      employeeId: '',
      type: 'advance',
      amount: 0,
      instalments: 1,
      startPeriod: thisMonth(),
      reason: '',
    },
  })
  useEffect(() => {
    if (open)
      form.reset({
        employeeId: '',
        type: 'advance',
        amount: 0,
        instalments: 1,
        startPeriod: nextMonth(),
        reason: '',
      })
  }, [open, form])
  const type = form.watch('type')
  const amount = Number(form.watch('amount')) || 0
  const instalments = Number(form.watch('instalments')) || 1
  const startPeriod = form.watch('startPeriod')
  useEffect(() => {
    if (type === 'advance') form.setValue('instalments', 1)
  }, [type, form])

  const onSubmit = form.handleSubmit(async (payload) => {
    try {
      await create.mutateAsync(payload)
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors)
        for (const [field, message] of Object.entries(error.fieldErrors))
          form.setError(field as keyof AdvanceFormValues, { message })
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('hr.advances.new')}</DialogTitle>
          <DialogDescription>{t('hr.advances.newDescription')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <FormField
              control={form.control}
              name="employeeId"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel required>{t('hr.common.employee')}</FormLabel>
                  <EmployeeSelect
                    value={field.value || null}
                    onChange={field.onChange}
                    invalid={fieldState.invalid}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
            <SelectField
              control={form.control}
              name="type"
              label={t('hr.advances.type')}
              options={ADVANCE_TYPES.map((x) => ({ value: x, label: t(`hr.advances.types.${x}`) }))}
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField
                control={form.control}
                name="amount"
                label={t('hr.advances.amount')}
                type="number"
                inputMode="decimal"
                prefix="AED"
                required
              />
              <TextField
                control={form.control}
                name="instalments"
                label={t('hr.advances.instalments')}
                type="number"
                inputMode="numeric"
                required
              />
            </div>
            <FormField
              control={form.control}
              name="startPeriod"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('hr.advances.startPeriod')}</FormLabel>
                  <MonthSwitcher value={field.value} onChange={field.onChange} />
                  <FormMessage />
                </FormItem>
              )}
            />
            {amount > 0 && (
              <p className="rounded-md bg-muted p-2 text-sm">
                {t('hr.advances.schedule', {
                  count: instalments,
                  amount: locale.currency(Math.round((amount / instalments) * 100) / 100),
                  month: startPeriod ? monthLabel(startPeriod, locale.lang) : '',
                })}
              </p>
            )}
            <TextAreaField
              control={form.control}
              name="reason"
              label={t('hr.advances.reason')}
              rows={2}
              required
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Gratuity calculator ───────────────────────────────────────────────── */

function GratuityTab() {
  const { t } = useTranslation()
  const locale = useLocale()
  const rules = useHrRules()
  const ids = { basic: useId(), start: useId(), end: useId(), unpaid: useId() }
  const [employeeId, setEmployeeId] = useState<string | null>(null)
  const employee = useQuery({
    queryKey: employeeKeys.detail(employeeId ?? ''),
    queryFn: () => hrApi.employee(employeeId!),
    enabled: Boolean(employeeId),
  })
  const [basic, setBasic] = useState('4000')
  const [start, setStart] = useState('2020-01-01')
  const [end, setEnd] = useState(todayDubai())
  const [unpaid, setUnpaid] = useState('0')
  useEffect(() => {
    if (!employee.data) return
    setBasic(String(employee.data.salary.basic))
    setStart(employee.data.hireDate)
  }, [employee.data])

  if (rules.isError) return <ErrorState error={rules.error} onRetry={() => void rules.refetch()} />
  if (!rules.data) return <BlockSkeleton rows={6} />
  const g = rules.data.gratuity
  const valid = Number(basic) > 0 && start && end && end >= start
  const result = valid
    ? calculateGratuity(
        {
          basicSalary: Number(basic),
          startDate: start,
          endDate: end,
          unpaidLeaveDays: Number(unpaid) || 0,
        },
        g,
      )
    : null

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Calculator className="size-4 text-primary" aria-hidden />
            {t('hr.gratuity.title')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>{t('hr.gratuity.prefill')}</Label>
            <EmployeeSelect
              value={employeeId}
              onChange={setEmployeeId}
              placeholder={t('hr.gratuity.manual')}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.basic}>{t('hr.gratuity.basic')}</Label>
            <Input
              id={ids.basic}
              type="number"
              min={0}
              inputMode="decimal"
              value={basic}
              onChange={(e) => setBasic(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={ids.start}>{t('hr.gratuity.start')}</Label>
              <Input
                id={ids.start}
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={ids.end}>{t('hr.gratuity.end')}</Label>
              <Input
                id={ids.end}
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.unpaid}>{t('hr.gratuity.unpaidDays')}</Label>
            <Input
              id={ids.unpaid}
              type="number"
              min={0}
              value={unpaid}
              onChange={(e) => setUnpaid(e.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t('hr.gratuity.rulesLine', {
              first: g.daysFirstFiveYears,
              after: g.daysAfterFiveYears,
              cap: g.capYears,
              min: g.minServiceYears,
              basis: t(`hr.rules.basis.${g.dailyWageBasis}`),
            })}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('hr.gratuity.result')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!result ? (
            <EmptyState compact icon={Scale} title={t('hr.gratuity.fillIn')} />
          ) : (
            <>
              <div className="rounded-lg bg-primary/5 p-4">
                <div className="text-sm text-muted-foreground">{t('hr.gratuity.amount')}</div>
                <div className="num text-3xl font-semibold text-primary">
                  {locale.currency(result.amount)}
                </div>
                {!result.eligible && (
                  <Badge variant="warning" className="mt-2">
                    {t('hr.gratuity.notEligible', { count: g.minServiceYears })}
                  </Badge>
                )}
                {result.capped && (
                  <Badge variant="info" className="mt-2">
                    {t('hr.gratuity.capped', { count: g.capYears })}
                  </Badge>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                <dt className="text-muted-foreground">{t('hr.gratuity.serviceDays')}</dt>
                <dd className="num text-end">{locale.number(result.serviceDays)}</dd>
                <dt className="text-muted-foreground">{t('hr.gratuity.serviceYears')}</dt>
                <dd className="num text-end">{locale.number(result.serviceYears)}</dd>
                <dt className="text-muted-foreground">{t('hr.gratuity.dailyWage')}</dt>
                <dd className="num text-end">{locale.currency(result.dailyWage)}</dd>
                <dt className="text-muted-foreground">
                  {t('hr.gratuity.firstFive', { days: g.daysFirstFiveYears })}
                </dt>
                <dd className="num text-end">
                  {t('hr.gratuity.daysValue', { value: locale.number(result.firstFiveYearsDays) })}
                </dd>
                <dt className="text-muted-foreground">
                  {t('hr.gratuity.afterFive', { days: g.daysAfterFiveYears })}
                </dt>
                <dd className="num text-end">
                  {t('hr.gratuity.daysValue', { value: locale.number(result.afterFiveYearsDays) })}
                </dd>
                <dt className="text-muted-foreground">{t('hr.gratuity.beforeCap')}</dt>
                <dd className="num text-end">{locale.currency(result.amountBeforeCap)}</dd>
                <dt className="text-muted-foreground">{t('hr.gratuity.cap')}</dt>
                <dd className="num text-end">{locale.currency(result.cap)}</dd>
              </dl>
            </>
          )}
          <p
            role="note"
            className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed"
          >
            {t('hr.gratuity.legalNote')}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

/* ─── Staff performance ─────────────────────────────────────────────────── */

function PerformanceTab() {
  const { t } = useTranslation()
  const locale = useLocale()
  const [to, setTo] = useState(todayDubai())
  const [from, setFrom] = useState(addDays(todayDubai(), -29))
  const [branchId, setBranchId] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<keyof StaffPerformance>('sales')
  const perf = useStaffPerformance({ from, to, branchId: branchId ?? undefined })
  const rows = useMemo(
    () =>
      [...(perf.data ?? [])].sort((a, b) => Number(b[sortKey] ?? -1) - Number(a[sortKey] ?? -1)),
    [perf.data, sortKey],
  )
  const head = (key: keyof StaffPerformance, label: string) => (
    <th className="p-3 text-end" aria-sort={sortKey === key ? 'descending' : undefined}>
      <button
        type="button"
        className={cn('hover:text-foreground', sortKey === key && 'font-semibold text-foreground')}
        onClick={() => setSortKey(key)}
      >
        {label}
      </button>
    </th>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <DateInput value={from} onChange={(v) => v && setFrom(v)} label={t('hr.common.from')} />
        <span className="text-muted-foreground">–</span>
        <DateInput value={to} onChange={(v) => v && setTo(v)} label={t('hr.common.to')} />
        <BranchSelect value={branchId} onChange={setBranchId} />
      </div>
      {perf.isError ? (
        <ErrorState error={perf.error} onRetry={() => void perf.refetch()} />
      ) : !perf.data ? (
        <BlockSkeleton rows={8} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ChartColumn}
          title={t('hr.performance.emptyTitle')}
          description={t('hr.performance.emptyDescription')}
        />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('hr.performance.salesByStaff')}</CardTitle>
            </CardHeader>
            <CardContent>
              <HBarChart
                label={t('hr.performance.salesByStaff')}
                data={rows
                  .slice(0, 8)
                  .map((r) => ({ key: r.userId, label: r.name, value: r.sales }))}
                format={(n) => locale.currency(n)}
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="p-3 text-start">{t('hr.common.employee')}</th>
                    {head('orders', t('hr.performance.orders'))}
                    {head('sales', t('hr.performance.sales'))}
                    {head('averageTicket', t('hr.performance.averageTicket'))}
                    {head('guests', t('hr.performance.guests'))}
                    {head('voids', t('hr.performance.voids'))}
                    {head('tips', t('hr.performance.tips'))}
                    {head('rating', t('hr.performance.rating'))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.userId} className="border-t">
                      <td className="p-3">
                        <div className="font-medium">{r.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {t(`hr.performance.roles.${r.role}`)}
                        </div>
                      </td>
                      <td className="num p-3 text-end">{locale.number(r.orders)}</td>
                      <td className="num p-3 text-end font-medium">{locale.currency(r.sales)}</td>
                      <td className="num p-3 text-end">{locale.currency(r.averageTicket)}</td>
                      <td className="num p-3 text-end">{locale.number(r.guests)}</td>
                      <td className={cn('num p-3 text-end', r.voids > 0 && 'text-destructive')}>
                        {r.voids > 0 ? `${r.voids} · ${locale.currency(r.voidAmount)}` : '—'}
                      </td>
                      <td className="num p-3 text-end">{locale.currency(r.tips)}</td>
                      <td className="num p-3 text-end">
                        {r.rating != null ? (
                          <span className="inline-flex items-center gap-1">
                            <Star className="size-3.5 fill-gold text-gold" aria-hidden />
                            {r.rating.toFixed(1)}
                            <span className="text-xs text-muted-foreground">
                              ({r.ratingsCount})
                            </span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
