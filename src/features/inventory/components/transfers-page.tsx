import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { ArrowLeftRight, ArrowRight, Ban, PackageCheck, Plus, Send, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
import { StatusBadge } from '@/components/back-office/status-badge'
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
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { applyFieldErrors } from '../api/bo-cache'
import {
  useCreateTransfer,
  useStoreStock,
  useTransferAction,
  useTransfers,
} from '../api/use-inventory'
import { useInventoryOptions } from '../api/use-inventory-options'
import { convertQty, displayQty } from '../lib/units'
import {
  type MeasureUnit,
  type TransferFormValues,
  transferFormSchema,
  type TransferRow,
} from '../schemas/inventory.schema'
import { InventoryTabs } from './inventory-tabs'
import { ConversionHint, parseQty, QtyUnitInput } from './qty-unit-input'

const routeApi = getRouteApi('/_app/inventory/transfers')
const DEFAULT_SORT: SortingState = [{ id: 'createdAt', desc: true }]

/** Moves stock between stores: draft → sent (leaves the source) → received (enters the target). */
export function TransfersPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const options = useInventoryOptions()
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t('bo.common.status'),
        type: 'status',
        options: [
          {
            value: 'draft',
            label: t('bo.status.transfer.draft'),
            dotClassName: 'bg-muted-foreground',
          },
          { value: 'sent', label: t('bo.status.transfer.sent'), dotClassName: 'bg-info' },
          {
            value: 'received',
            label: t('bo.status.transfer.received'),
            dotClassName: 'bg-success',
          },
          {
            value: 'cancelled',
            label: t('bo.status.transfer.cancelled'),
            dotClassName: 'bg-border',
          },
        ],
      },
      {
        id: 'from',
        label: t('bo.common.from'),
        type: 'multiSelect',
        options: options.storeOptions,
      },
      { id: 'to', label: t('bo.common.to'), type: 'multiSelect', options: options.storeOptions },
      { id: 'date', label: t('bo.common.date'), type: 'dateRange' },
    ],
    [t, options.storeOptions],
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
  const query = useTransfers(toListQuery(state))
  const opened = query.data?.data.find((r) => r.id === openId) ?? null

  const columns = useMemo<ColumnDef<TransferRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: t('bo.transfers.columns.number'),
        enableHiding: false,
        meta: { label: t('bo.transfers.columns.number') },
        cell: ({ row }) => (
          <span className="font-mono text-sm font-medium">{row.original.number}</span>
        ),
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('bo.common.date'),
        meta: { label: t('bo.common.date') },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{f.dateTime(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'route',
        accessorFn: (r) =>
          `${options.storeName(r.fromStoreId)} → ${options.storeName(r.toStoreId)}`,
        enableSorting: false,
        header: t('bo.transfers.columns.route'),
        meta: { label: t('bo.transfers.columns.route') },
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            {options.storeName(row.original.fromStoreId)}
            <ArrowRight
              className="size-3.5 text-muted-foreground rtl:rotate-180"
              aria-label={t('bo.common.to')}
            />
            {options.storeName(row.original.toStoreId)}
          </span>
        ),
      },
      {
        id: 'lines',
        accessorFn: (r) => r.lines.length,
        enableSorting: false,
        header: t('bo.common.ingredients'),
        meta: { label: t('bo.common.ingredients'), align: 'end' },
        cell: ({ row }) => <span className="num">{row.original.lines.length}</span>,
      },
      {
        id: 'status',
        accessorKey: 'status',
        enableSorting: false,
        header: t('bo.common.status'),
        meta: { label: t('bo.common.status'), filterId: 'status' },
        cell: ({ row }) => {
          const r = row.original
          const short =
            r.status === 'received' && r.lines.some((l) => (l.receivedQty ?? 0) < l.qty - 1e-6)
          return (
            <span className="flex items-center gap-1.5">
              <StatusBadge domain="transfer" status={r.status} />
              {short && <span className="text-xs text-warning">{t('bo.transfers.short')}</span>}
            </span>
          )
        },
      },
      {
        id: 'createdBy',
        accessorKey: 'createdByName',
        enableSorting: false,
        header: t('bo.common.by'),
        meta: { label: t('bo.common.by') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.createdByName}</span>
        ),
      },
      {
        id: 'note',
        accessorKey: 'note',
        enableSorting: false,
        header: t('bo.common.note'),
        meta: { label: t('bo.common.note') },
        cell: ({ row }) => (
          <span className="line-clamp-1 text-muted-foreground">{row.original.note || '—'}</span>
        ),
      },
    ],
    [t, f, options],
  )

  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        description={t('bo.transfers.description')}
        breadcrumbs={[
          { label: t('nav.inventory'), to: '/inventory' },
          { label: t('bo.inventory.tabs.transfers') },
        ]}
        actions={
          <Can permission={['inventory.create', 'inventory.edit']} mode="any">
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t('bo.transfers.new')}
            </Button>
          </Can>
        }
      >
        <InventoryTabs active="transfers" />
      </PageHeader>

      <DataTable
        tableId="stock-transfers"
        ariaLabel={t('bo.inventory.tabs.transfers')}
        columns={columns}
        query={query}
        state={state}
        onStateChange={setState}
        getRowId={(r) => r.id}
        filters={filters}
        searchPlaceholder={t('bo.transfers.search')}
        onRowClick={(r) => setOpenId(r.id)}
        defaultHiddenColumns={['note']}
        emptyState={{ icon: ArrowLeftRight, title: t('bo.transfers.emptyTitle') }}
      />

      <CreateTransferSheet open={creating} onOpenChange={setCreating} />
      <TransferSheet transfer={opened} onOpenChange={(o) => !o && setOpenId(null)} />
    </>
  )
}

/* ─── Create ────────────────────────────────────────────────────────────── */

const emptyLine = (): TransferFormValues['lines'][number] => ({
  ingredientId: '',
  qty: '' as unknown as number,
  unit: 'g',
})

function CreateTransferSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const create = useCreateTransfer()
  const form = useForm<TransferFormValues>({ resolver: zodResolver(transferFormSchema) })
  const lines = useFieldArray({ control: form.control, name: 'lines' })

  useEffect(() => {
    if (!open) return
    const main = options.stores.find((s) => s.kind === 'main')
    const kitchen = options.stores.find((s) => s.kind === 'kitchen')
    form.reset({
      fromStoreId: main?.id ?? '',
      toStoreId: kitchen?.id ?? '',
      note: '',
      lines: [emptyLine()],
    })
  }, [open, options.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const fromStoreId = useWatch({ control: form.control, name: 'fromStoreId' })
  const watched = useWatch({ control: form.control, name: 'lines' }) ?? []
  const available = useStoreStock(open ? fromStoreId : null)

  const shortages = watched.map((l) => {
    const ing = options.ingredient(l.ingredientId)
    const n = parseQty(l.qty)
    if (!ing || !Number.isFinite(n) || !available.data) return false
    try {
      return convertQty(n, l.unit, ing.baseUnit) > (available.data.get(ing.id) ?? 0) + 1e-6
    } catch {
      return false
    }
  })

  const focusCell = (index: number) =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-transfer-cell="${index}:ingredient"]`)?.focus(),
    )

  const submit = (send: boolean) =>
    form.handleSubmit((values) =>
      create.mutate(
        { ...values, send },
        {
          onSuccess: () => onOpenChange(false),
          onError: (e) => applyFieldErrors(e, form.setError),
        },
      ),
    )

  const prepare = () => {
    // Untouched rows are dropped; keep one so the "add a line" message shows
    const kept = form.getValues('lines').filter((l) => l.ingredientId)
    form.setValue('lines', kept)
  }

  const linesError = form.formState.errors.lines
  const linesMessage = linesError?.message ?? linesError?.root?.message

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-3xl">
        <Form {...form}>
          <form
            className="flex h-full flex-col"
            noValidate
            onSubmit={(e) => {
              prepare()
              void submit(false)(e)
            }}
          >
            <SheetHeader>
              <SheetTitle>{t('bo.transfers.new')}</SheetTitle>
              <SheetDescription>{t('bo.transfers.newDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {(['fromStoreId', 'toStoreId'] as const).map((name) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {t(name === 'fromStoreId' ? 'bo.common.from' : 'bo.common.to')}
                        </FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder={t('bo.common.select')} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {options.storeOptions.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-56">{t('bo.common.ingredient')}</TableHead>
                      <TableHead className="text-end">{t('bo.transfers.available')}</TableHead>
                      <TableHead className="min-w-44">{t('bo.common.qty')}</TableHead>
                      <TableHead className="w-10">
                        <span className="sr-only">{t('common.remove')}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.fields.map((row, index) => {
                      const line = watched[index]
                      const ing = options.ingredient(line?.ingredientId)
                      const have = ing ? available.data?.get(ing.id) : undefined
                      const errors = form.formState.errors.lines?.[index]
                      return (
                        <TableRow key={row.id} className="align-top">
                          <TableCell>
                            <Combobox
                              value={line?.ingredientId}
                              data-transfer-cell={`${index}:ingredient`}
                              onChange={(id) => {
                                form.setValue(`lines.${index}.ingredientId`, id, {
                                  shouldValidate: true,
                                })
                                const next = options.ingredient(id)
                                if (next)
                                  form.setValue(
                                    `lines.${index}.unit`,
                                    next.baseUnit === 'piece'
                                      ? 'piece'
                                      : next.baseUnit === 'g'
                                        ? 'kg'
                                        : 'l',
                                  )
                              }}
                              onSelected={() =>
                                requestAnimationFrame(() =>
                                  document
                                    .querySelector<HTMLElement>(
                                      `[data-transfer-cell="${index}:qty"]`,
                                    )
                                    ?.focus(),
                                )
                              }
                              options={options.ingredientOptions}
                              placeholder={t('bo.common.select')}
                              searchPlaceholder={t('bo.common.search')}
                              aria-label={t('bo.common.ingredient')}
                              aria-invalid={Boolean(errors?.ingredientId)}
                            />
                          </TableCell>
                          <TableCell className="num whitespace-nowrap pt-4 text-end text-muted-foreground">
                            {ing && have !== undefined ? f.stockQty(have, ing.baseUnit) : '—'}
                          </TableCell>
                          <TableCell>
                            <QtyUnitInput
                              data-transfer-cell={`${index}:qty`}
                              qty={line?.qty ?? ''}
                              unit={line?.unit ?? 'g'}
                              baseUnit={ing?.baseUnit ?? 'g'}
                              disabled={!ing}
                              invalid={Boolean(errors?.qty) || shortages[index]}
                              onQtyChange={(v) =>
                                form.setValue(`lines.${index}.qty`, v as unknown as number)
                              }
                              onUnitChange={(u: MeasureUnit, converted) => {
                                form.setValue(`lines.${index}.unit`, u)
                                form.setValue(`lines.${index}.qty`, converted as unknown as number)
                              }}
                              onKeyDown={(e) => {
                                if (e.key !== 'Enter') return
                                e.preventDefault()
                                if (index === lines.fields.length - 1) lines.append(emptyLine())
                                focusCell(index + 1)
                              }}
                            />
                            {shortages[index] ? (
                              <p className="mt-1 text-xs text-destructive">
                                {t('bo.transfers.notEnough')}
                              </p>
                            ) : (
                              <ConversionHint
                                qty={line?.qty ?? ''}
                                unit={line?.unit ?? 'g'}
                                ingredient={ing}
                                className="mt-1"
                              />
                            )}
                            {errors?.qty?.message && (
                              <p className="mt-1 text-xs text-destructive">
                                {t(errors.qty.message)}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t('common.remove')}
                              disabled={lines.fields.length === 1}
                              onClick={() => lines.remove(index)}
                            >
                              <Trash2 />
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    lines.append(emptyLine())
                    focusCell(lines.fields.length)
                  }}
                >
                  <Plus />
                  {t('bo.transfers.addLine')}
                </Button>
                <span className="text-xs text-muted-foreground">{t('bo.transfers.enterHint')}</span>
              </div>
              {linesMessage && (
                <p className="text-sm font-medium text-destructive">{t(linesMessage)}</p>
              )}

              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.common.note')}</FormLabel>
                    <FormControl>
                      <Textarea rows={2} maxLength={200} {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="outline"
                loading={create.isPending && !create.variables?.send}
              >
                {t('bo.transfers.saveDraft')}
              </Button>
              <Button
                type="button"
                disabled={shortages.some(Boolean)}
                loading={create.isPending && create.variables?.send}
                onClick={(e) => {
                  prepare()
                  void submit(true)(e)
                }}
              >
                <Send />
                {t('bo.transfers.sendNow')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}

/* ─── Detail / receive ──────────────────────────────────────────────────── */

function TransferSheet({
  transfer,
  onOpenChange,
}: {
  transfer: TransferRow | null
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const confirm = useConfirm()
  const options = useInventoryOptions()
  const action = useTransferAction()
  const canAct = usePermission(['inventory.create', 'inventory.edit'], 'any')
  const [received, setReceived] = useState<Record<string, { qty: string; unit: MeasureUnit }>>({})

  useEffect(() => {
    if (!transfer) return
    const next: Record<string, { qty: string; unit: MeasureUnit }> = {}
    for (const l of transfer.lines) {
      const ing = options.ingredient(l.ingredientId)
      const d = displayQty(l.qty, ing?.baseUnit ?? 'g')
      next[l.ingredientId] = { qty: String(d.qty), unit: d.unit }
    }
    setReceived(next)
  }, [transfer?.id, options.data]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!transfer) return <Sheet open={false} onOpenChange={onOpenChange} />

  const receiving = transfer.status === 'sent' && canAct
  const toStock = (ingredientId: string): number | null => {
    const ing = options.ingredient(ingredientId)
    const r = received[ingredientId]
    const n = parseQty(r?.qty)
    if (!ing || !r || !Number.isFinite(n) || n < 0) return null
    try {
      return convertQty(n, r.unit, ing.baseUnit)
    } catch {
      return null
    }
  }

  const run = async (kind: 'send' | 'receive' | 'cancel') => {
    if (kind === 'cancel') {
      const ok = await confirm({
        title: t('bo.transfers.cancelTitle', { number: transfer.number }),
        description: t('bo.transfers.cancelDescription'),
        confirmLabel: t('bo.transfers.cancel'),
        destructive: true,
      })
      if (!ok) return
    }
    let lines: { ingredientId: string; receivedQty: number }[] | undefined
    if (kind === 'receive') {
      lines = transfer.lines.map((l) => ({
        ingredientId: l.ingredientId,
        receivedQty: toStock(l.ingredientId) ?? l.qty,
      }))
      const short = lines.filter((l, i) => l.receivedQty < transfer.lines[i]!.qty - 1e-6).length
      if (short) {
        const ok = await confirm({
          title: t('bo.transfers.shortTitle', { count: short }),
          description: t('bo.transfers.shortDescription'),
          confirmLabel: t('bo.transfers.receive'),
        })
        if (!ok) return
      }
    }
    action.mutate(
      { id: transfer.id, action: kind, lines },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{transfer.number}</span>
            <StatusBadge domain="transfer" status={transfer.status} />
          </SheetTitle>
          <SheetDescription className="flex items-center gap-1.5">
            {options.storeName(transfer.fromStoreId)}
            <ArrowRight className="size-3.5 rtl:rotate-180" aria-label={t('bo.common.to')} />
            {options.storeName(transfer.toStoreId)}
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">{t('bo.transfers.createdBy')}</dt>
              <dd>
                {transfer.createdByName} · {f.dateTime(transfer.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('bo.transfers.sentAt')}</dt>
              <dd>{transfer.sentAt ? f.dateTime(transfer.sentAt) : '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('bo.transfers.receivedAt')}</dt>
              <dd>{transfer.receivedAt ? f.dateTime(transfer.receivedAt) : '—'}</dd>
            </div>
          </dl>
          {transfer.note && <p className="rounded-lg bg-muted/50 p-3 text-sm">{transfer.note}</p>}
          {receiving && (
            <p className="text-sm text-muted-foreground">{t('bo.transfers.receiveHint')}</p>
          )}

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('bo.common.ingredient')}</TableHead>
                  <TableHead className="text-end">{t('bo.transfers.sent')}</TableHead>
                  <TableHead className={receiving ? 'min-w-44' : 'text-end'}>
                    {t('bo.transfers.received')}
                  </TableHead>
                  {!receiving && transfer.status === 'received' && (
                    <TableHead className="text-end">{t('bo.transfers.difference')}</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {transfer.lines.map((l) => {
                  const ing = options.ingredient(l.ingredientId)
                  const unit = ing?.baseUnit ?? 'g'
                  const got = receiving ? toStock(l.ingredientId) : l.receivedQty
                  const diff = got === null ? null : got - l.qty
                  const short = diff !== null && diff < -1e-6
                  const r = received[l.ingredientId]
                  return (
                    <TableRow key={l.ingredientId} className={cn(short && 'bg-warning/5')}>
                      <TableCell className="font-medium">
                        {f.localized(ing) || l.ingredientId}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap text-end">
                        {f.stockQty(l.qty, unit)}
                      </TableCell>
                      {receiving ? (
                        <TableCell>
                          <QtyUnitInput
                            qty={r?.qty ?? ''}
                            unit={r?.unit ?? unit}
                            baseUnit={unit}
                            invalid={short || got === null}
                            aria-label={t('bo.transfers.received')}
                            onQtyChange={(qty) =>
                              setReceived((s) => ({
                                ...s,
                                [l.ingredientId]: { qty, unit: r?.unit ?? unit },
                              }))
                            }
                            onUnitChange={(u, qty) =>
                              setReceived((s) => ({ ...s, [l.ingredientId]: { qty, unit: u } }))
                            }
                          />
                          {short && (
                            <p className="num mt-1 text-xs text-warning">
                              {t('bo.transfers.shortBy', { qty: f.stockQty(-diff!, unit) })}
                            </p>
                          )}
                        </TableCell>
                      ) : (
                        <TableCell className="num whitespace-nowrap text-end">
                          {l.receivedQty === null ? '—' : f.stockQty(l.receivedQty, unit)}
                        </TableCell>
                      )}
                      {!receiving && transfer.status === 'received' && (
                        <TableCell
                          className={cn(
                            'num whitespace-nowrap text-end',
                            short ? 'font-medium text-warning' : 'text-muted-foreground',
                          )}
                        >
                          {diff === null || Math.abs(diff) < 1e-6
                            ? '—'
                            : `${diff < 0 ? '−' : '+'}${f.stockQty(Math.abs(diff), unit)}`}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </SheetBody>
        {canAct && (transfer.status === 'draft' || transfer.status === 'sent') && (
          <SheetFooter>
            {transfer.status === 'draft' && (
              <>
                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => void run('cancel')}
                >
                  <Ban />
                  {t('bo.transfers.cancel')}
                </Button>
                <Button loading={action.isPending} onClick={() => void run('send')}>
                  <Send />
                  {t('bo.transfers.send')}
                </Button>
              </>
            )}
            {transfer.status === 'sent' && (
              <Button
                loading={action.isPending}
                disabled={transfer.lines.some((l) => toStock(l.ingredientId) === null)}
                onClick={() => void run('receive')}
              >
                <PackageCheck />
                {t('bo.transfers.receive')}
              </Button>
            )}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}
