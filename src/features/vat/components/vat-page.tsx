import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  FileCheck2,
  FileText,
  Landmark,
  Printer,
  Scale,
  Settings2,
  ShieldAlert,
} from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { PrintSheet, PrintTable, printA4 } from '@/components/back-office/print-sheet'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import {
  DataTable,
  type FilterDef,
  type TableSearch,
  toListQuery,
  useTableUrlState,
} from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { AccountingTabs } from '@/features/accounting/components/finance-ui'
import { onBoError } from '@/features/inventory/api/bo-cache'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { VatSettingsSection } from '@/features/settings/components/vat-settings-section'
import { cn } from '@/lib/utils'
import {
  fetchAllVatDocuments,
  useFileVatReturn,
  useVatDocuments,
  useVatPeriods,
  useVatSettings,
  useVatSummary,
} from '../api/use-vat'
import {
  EMIRATES,
  type VatBox,
  VAT_DOC_KINDS,
  type VatDocKind,
  type VatDocument,
  type VatPeriod,
} from '../schemas/vat.schema'

const routeApi = getRouteApi('/_app/accounting/vat')
const DEFAULT_SORT: SortingState = [{ id: 'date', desc: true }]
const OUTPUT_KINDS: VatDocKind[] = ['sales', 'refund']
const INPUT_KINDS: VatDocKind[] = ['purchase', 'supplierReturn', 'expense']
const SECTIONS = [
  {
    key: 'outputs',
    boxes: ['1a', '1b', '1c', '1d', '1e', '1f', '1g', '2', '3', '4', '5', '6', '7', '8'],
  },
  { key: 'inputs', boxes: ['9', '10', '11'] },
  { key: 'net', boxes: ['12', '13', '14'] },
] as const
const TOTAL_BOXES = new Set(['8', '11', '14'])

/** Which documents make up a box (null: the box has no documents behind it). */
function drillFilter(box: VatBox): { kind: VatDocKind[]; emirate?: string[] } | null {
  if ((EMIRATES as readonly string[]).includes(box.key))
    return { kind: OUTPUT_KINDS, emirate: [box.key] }
  if (box.box === '8' || box.box === '12') return { kind: OUTPUT_KINDS }
  if (box.box === '9' || box.box === '11' || box.box === '13') return { kind: INPUT_KINDS }
  return null
}

const STATUS_STYLE = {
  open: { variant: 'info', icon: CircleDashed },
  due: { variant: 'warning', icon: CalendarClock },
  filed: { variant: 'success', icon: CheckCircle2 },
} as const

/** Section 12 — output vs input VAT, a VAT 201-style return and the documents behind it. */
export function VatPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const confirm = useConfirm()
  const settings = useVatSettings()
  const periods = useVatPeriods()
  const branches = useBranchOptions()
  const fileReturn = useFileVatReturn()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const docsRef = useRef<HTMLDivElement>(null)

  const list = periods.data ?? []
  const fallback =
    list.find((p) => p.status === 'due') ?? list.find((p) => p.status === 'open') ?? list[0]
  const period: VatPeriod | undefined = list.find((p) => p.key === search.period) ?? fallback
  const range = period ? { from: period.from, to: period.to } : null
  const summary = useVatSummary(range ? { ...range, branchId: null } : null)

  const periodLabel = (p: { from: string; to: string }) => `${f.date(p.from)} – ${f.date(p.to)}`
  const branchName = useCallback(
    (id: string | null) => {
      if (!id) return t('fin.common.company')
      const b = branches.data?.find((x) => x.id === id)
      return b ? f.localized(b) : id
    },
    [branches.data, f, t],
  )

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'kind',
        label: t('fin.vat.docKind'),
        type: 'multiSelect',
        options: VAT_DOC_KINDS.map((k) => ({ value: k, label: t(`fin.vat.kinds.${k}`) })),
      },
      {
        id: 'emirate',
        label: t('fin.vat.emirate'),
        type: 'multiSelect',
        options: EMIRATES.map((e) => ({ value: e, label: t(`fin.vat.emirates.${e}`) })),
      },
      {
        id: 'branchId',
        label: t('fin.common.branch'),
        type: 'multiSelect',
        options: (branches.data ?? []).map((b) => ({ value: b.id, label: f.localized(b) })),
      },
      { id: 'vat', label: t('fin.common.vat'), type: 'numberRange', unit: 'AED' },
    ],
    [t, f, branches.data],
  )
  const onSearchChange = useCallback(
    (next: TableSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  )
  const [state, setState] = useTableUrlState({
    search,
    onSearchChange,
    filters,
    defaultSort: DEFAULT_SORT,
  })
  const documents = useVatDocuments(toListQuery(state), range)

  const drill = (box: VatBox) => {
    const filter = drillFilter(box)
    if (!filter) return
    setState({
      ...state,
      page: 1,
      filters: { ...state.filters, kind: filter.kind, emirate: filter.emirate ?? [] },
    })
    docsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const onFile = async () => {
    if (!period) return
    const ok = await confirm({
      title: t('fin.vat.fileTitle'),
      description: t('fin.vat.fileDescription', { period: periodLabel(period) }),
      confirmLabel: t('fin.vat.markFiled'),
    })
    if (ok)
      fileReturn.mutate(period.key, {
        onSuccess: () => toast.success(t('fin.vat.filed', { period: periodLabel(period) })),
        onError: onBoError,
      })
  }

  const columns = useMemo<ColumnDef<VatDocument>[]>(
    () => [
      {
        id: 'date',
        accessorKey: 'date',
        header: t('fin.common.date'),
        meta: { label: t('fin.common.date') },
        cell: ({ row }) => <span className="whitespace-nowrap">{f.date(row.original.date)}</span>,
      },
      {
        id: 'kind',
        accessorFn: (d) => t(`fin.vat.kinds.${d.kind}`),
        header: t('fin.vat.docKind'),
        meta: { label: t('fin.vat.docKind'), filterId: 'kind' },
        cell: ({ row }) => (
          <Badge
            variant={OUTPUT_KINDS.includes(row.original.kind) ? 'brand' : 'outline'}
            className="whitespace-nowrap font-normal"
          >
            {t(`fin.vat.kinds.${row.original.kind}`)}
          </Badge>
        ),
      },
      {
        id: 'reference',
        accessorKey: 'reference',
        enableSorting: false,
        enableHiding: false,
        header: t('fin.vat.reference'),
        meta: { label: t('fin.vat.reference'), headerClassName: 'min-w-48' },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="num line-clamp-1 font-medium">{row.original.reference}</div>
            <div className="line-clamp-1 text-xs text-muted-foreground">
              {row.original.counterparty}
            </div>
          </div>
        ),
      },
      {
        id: 'branchId',
        accessorFn: (d) => branchName(d.branchId),
        enableSorting: false,
        header: t('fin.common.branch'),
        meta: { label: t('fin.common.branch'), filterId: 'branchId' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {branchName(row.original.branchId)}
          </span>
        ),
      },
      {
        id: 'emirate',
        accessorFn: (d) => t(`fin.vat.emirates.${d.emirate}`),
        enableSorting: false,
        header: t('fin.vat.emirate'),
        meta: { label: t('fin.vat.emirate'), filterId: 'emirate' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {t(`fin.vat.emirates.${row.original.emirate}`)}
          </span>
        ),
      },
      {
        id: 'base',
        accessorKey: 'base',
        header: t('fin.vat.taxable'),
        meta: { label: t('fin.vat.taxable'), align: 'end' },
        cell: ({ row }) => (
          <span className="num whitespace-nowrap">{f.money(row.original.base)}</span>
        ),
      },
      {
        id: 'vat',
        accessorKey: 'vat',
        header: t('fin.common.vat'),
        meta: { label: t('fin.common.vat'), align: 'end', filterId: 'vat' },
        cell: ({ row }) => (
          <span
            className={cn(
              'num whitespace-nowrap font-medium',
              row.original.vat < 0 && 'text-destructive',
            )}
          >
            {f.money(row.original.vat)}
          </span>
        ),
      },
    ],
    [t, f, branchName],
  )

  const s = summary.data
  const boxes = new Map((s?.boxes ?? []).map((b) => [b.box, b]))
  const boxLabel = (b: VatBox) =>
    (EMIRATES as readonly string[]).includes(b.key)
      ? t('fin.vat.boxes.standardRated', { emirate: t(`fin.vat.emirates.${b.key}`) })
      : t(`fin.vat.boxes.${b.key}`)

  const printReturn = () => {
    if (!s || !period) return
    printA4(
      <PrintSheet
        title={t('fin.vat.returnTitle')}
        subtitle={periodLabel(period)}
        meta={[
          { label: t('fin.vat.trn'), value: settings.data?.trn ?? '—' },
          { label: t('fin.vat.rate'), value: f.pct(s.rate, 0) },
          { label: t('fin.vat.dueDate'), value: f.date(period.dueDate) },
        ]}
        footer={<p>{t('fin.vat.accountantNote')}</p>}
      >
        <PrintTable
          head={[
            t('fin.vat.box'),
            t('fin.vat.boxDescription'),
            t('fin.vat.amount'),
            t('fin.common.vat'),
          ]}
          numeric={[2, 3]}
          rows={s.boxes.map((b) => [
            b.box,
            boxLabel(b),
            b.box === '12' || b.box === '13' || b.box === '14' ? '' : f.money(b.base),
            f.money(b.vat),
          ])}
        />
      </PrintSheet>,
    )
  }

  const status = period ? STATUS_STYLE[period.status] : null

  return (
    <>
      <PageHeader
        title={t('nav.accounting')}
        description={t('fin.vat.description')}
        breadcrumbs={[
          { label: t('nav.accounting'), to: '/accounting' },
          { label: t('fin.tabs.vat') },
        ]}
        actions={
          <>
            <Button variant="outline" onClick={() => setSettingsOpen(true)}>
              <Settings2 />
              {t('fin.vat.settings')}
            </Button>
            <Button variant="outline" onClick={printReturn} disabled={!s}>
              <Printer />
              {t('fin.common.print')}
            </Button>
            {period?.status === 'due' && (
              <Can permission="accounting.closePeriod">
                <Button onClick={() => void onFile()} loading={fileReturn.isPending}>
                  <FileCheck2 />
                  {t('fin.vat.markFiled')}
                </Button>
              </Can>
            )}
          </>
        }
      >
        <AccountingTabs active="vat" />
      </PageHeader>

      <Card
        role="note"
        className="mb-4 flex items-start gap-3 border-info/40 bg-info/5 p-4 text-sm"
      >
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
        <div className="space-y-0.5">
          <p className="font-medium">{t('fin.vat.accountantTitle')}</p>
          <p className="text-muted-foreground">{t('fin.vat.accountantNote')}</p>
        </div>
      </Card>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {periods.isPending ? (
          <Skeleton className="h-9 w-72" />
        ) : (
          <Select
            value={period?.key ?? ''}
            onValueChange={(v) =>
              void navigate({
                search: (cur) => ({ ...cur, period: v, page: undefined }),
                replace: true,
              })
            }
          >
            <SelectTrigger className="h-9 w-72" aria-label={t('fin.vat.period')}>
              <SelectValue placeholder={t('fin.vat.period')} />
            </SelectTrigger>
            <SelectContent>
              {list.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {periodLabel(p)} · {t(`fin.vat.status.${p.status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {period && status && (
          <>
            <Badge variant={status.variant} className="gap-1">
              <status.icon className="size-3.5" aria-hidden />
              {t(`fin.vat.status.${period.status}`)}
            </Badge>
            <span className="text-sm text-muted-foreground">
              {period.status === 'filed' && period.filedAt
                ? t('fin.vat.filedOn', { date: f.date(period.filedAt) })
                : t('fin.vat.dueOn', { date: f.date(period.dueDate) })}
            </span>
          </>
        )}
        {settings.data && (
          <span className="ms-auto text-sm text-muted-foreground">
            {t('fin.vat.trn')}:{' '}
            <span className="num font-medium text-foreground">{settings.data.trn}</span>
            {' · '}
            {t(`fin.vat.periodicities.${settings.data.periodicity}`)}
          </span>
        )}
      </div>

      {periods.isError ? (
        <Card>
          <ErrorState error={periods.error} onRetry={() => void periods.refetch()} />
        </Card>
      ) : !periods.isPending && list.length === 0 ? (
        <Card>
          <EmptyState icon={Landmark} title={t('fin.vat.noPeriods')} />
        </Card>
      ) : summary.isError ? (
        <Card className="mb-6">
          <ErrorState compact error={summary.error} onRetry={() => void summary.refetch()} />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              loading={!s}
              label={t('fin.vat.outputVat')}
              value={f.money(s?.outputVat ?? 0)}
              icon={ArrowUpFromLine}
              footer={t('fin.vat.onSales', { amount: f.money(s?.outputBase ?? 0) })}
            />
            <StatCard
              loading={!s}
              label={t('fin.vat.inputVat')}
              value={f.money(s?.inputVat ?? 0)}
              icon={ArrowDownToLine}
              footer={t('fin.vat.onPurchases', { amount: f.money(s?.inputBase ?? 0) })}
            />
            <StatCard
              loading={!s}
              label={(s?.netVat ?? 0) >= 0 ? t('fin.vat.netPayable') : t('fin.vat.netRefundable')}
              value={f.money(Math.abs(s?.netVat ?? 0))}
              icon={Scale}
            />
            <StatCard
              loading={!s}
              label={t('fin.vat.documents')}
              value={f.num(s?.documents ?? 0, 0)}
              icon={FileText}
            />
          </div>

          <div className="mb-6 grid gap-6 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="overflow-hidden">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">{t('fin.vat.returnTitle')}</h2>
                <p className="text-xs text-muted-foreground">{t('fin.vat.returnHint')}</p>
              </div>
              {!s ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 10 }, (_, i) => (
                    <Skeleton key={i} className="h-7 w-full" />
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" aria-label={t('fin.vat.returnTitle')}>
                    <thead className="bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="w-14 px-3 py-2 text-start font-medium">
                          {t('fin.vat.box')}
                        </th>
                        <th className="px-3 py-2 text-start font-medium">
                          {t('fin.vat.boxDescription')}
                        </th>
                        <th className="px-3 py-2 text-end font-medium">{t('fin.vat.amount')}</th>
                        <th className="px-3 py-2 text-end font-medium">{t('fin.common.vat')}</th>
                      </tr>
                    </thead>
                    {SECTIONS.map((sec) => (
                      <tbody key={sec.key} className="divide-y border-t">
                        <tr className="bg-muted/20">
                          <th
                            colSpan={4}
                            scope="rowgroup"
                            className="px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                          >
                            {t(`fin.vat.sections.${sec.key}`)}
                          </th>
                        </tr>
                        {sec.boxes.map((no) => {
                          const b = boxes.get(no)
                          if (!b) return null
                          const canDrill = drillFilter(b) !== null && (b.vat !== 0 || b.base !== 0)
                          const total = TOTAL_BOXES.has(no)
                          return (
                            <tr
                              key={no}
                              className={cn(
                                total && 'bg-muted/30 font-semibold',
                                canDrill && 'cursor-pointer hover:bg-muted/40',
                                b.vat === 0 && b.base === 0 && !total && 'text-muted-foreground',
                              )}
                              onClick={canDrill ? () => drill(b) : undefined}
                            >
                              <td className="num px-3 py-1.5">{b.box}</td>
                              <td className="px-3 py-1.5">
                                {canDrill ? (
                                  <button
                                    type="button"
                                    className="text-start underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      drill(b)
                                    }}
                                    aria-label={t('fin.vat.drill', { box: b.box })}
                                  >
                                    {boxLabel(b)}
                                  </button>
                                ) : (
                                  boxLabel(b)
                                )}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-1.5 text-end">
                                {sec.key === 'net' ? '' : f.money(b.base)}
                              </td>
                              <td
                                className={cn(
                                  'num whitespace-nowrap px-3 py-1.5 text-end',
                                  no === '14' && 'text-base font-bold',
                                )}
                              >
                                {f.money(b.vat)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    ))}
                  </table>
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">{t('fin.vat.byMonth')}</h2>
              </div>
              {!s ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-7 w-full" />
                  ))}
                </div>
              ) : s.byMonth.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  {t('fin.vat.noDocuments')}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" aria-label={t('fin.vat.byMonth')}>
                    <thead className="bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-start font-medium">{t('fin.vat.month')}</th>
                        <th className="px-3 py-2 text-end font-medium">{t('fin.vat.output')}</th>
                        <th className="px-3 py-2 text-end font-medium">{t('fin.vat.input')}</th>
                        <th className="px-3 py-2 text-end font-medium">{t('fin.vat.net')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {s.byMonth.map((m) => (
                        <tr key={m.month}>
                          <td className="whitespace-nowrap px-3 py-1.5">
                            {f.date(`${m.month}-01`).replace(/^\d+\s*/, '')}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-1.5 text-end">
                            {f.money(m.outputVat)}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-1.5 text-end">
                            {f.money(m.inputVat)}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-1.5 text-end font-medium">
                            {f.money(m.outputVat - m.inputVat)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <div ref={docsRef} className="scroll-mt-20">
        <h2 className="mb-3 text-base font-semibold">{t('fin.vat.documentsTitle')}</h2>
        <DataTable
          tableId="vat-documents"
          ariaLabel={t('fin.vat.documentsTitle')}
          columns={columns}
          query={documents}
          state={state}
          onStateChange={setState}
          getRowId={(d) => d.id}
          filters={filters}
          searchPlaceholder={t('fin.vat.search')}
          defaultHiddenColumns={['emirate']}
          emptyState={{
            icon: FileText,
            title: t('fin.vat.noDocuments'),
            description: t('fin.vat.noDocumentsHint'),
          }}
          exportOptions={{
            fileName: period ? `vat-documents-${period.key}` : 'vat-documents',
            fetchAll: (st) =>
              range ? fetchAllVatDocuments(toListQuery(st), range) : Promise.resolve([]),
          }}
        />
      </div>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent className="sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>{t('fin.vat.settings')}</SheetTitle>
            <SheetDescription>{t('fin.vat.settingsDescription')}</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <VatSettingsSection stacked onSaved={() => setSettingsOpen(false)} />
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  )
}
