import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Mail,
  MessageCircle,
  PackageCheck,
  Plus,
  Printer,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Combobox } from '@/components/back-office/combobox'
import { PrintSheet, PrintTable, printA4 } from '@/components/back-office/print-sheet'
import { Segmented } from '@/components/back-office/segmented'
import { StatusBadge } from '@/components/back-office/status-badge'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import {
  type InventoryOptions,
  useInventoryOptions,
} from '@/features/inventory/api/use-inventory-options'
import { parseQty } from '@/features/inventory/components/qty-unit-input'
import { useBoSettings } from '@/features/recipes/api/use-recipes'
import { usePermission } from '@/hooks/use-permission'
import { toIsoDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  usePoAction,
  usePurchaseOrder,
  useSavePurchaseOrder,
  useSupplier,
} from '../api/use-purchasing'
import { poTotals } from '../lib/po-totals'
import {
  type PoFormValues,
  poFormSchema,
  type PoMessage,
  type PurchaseOrderDetail,
} from '../schemas/purchasing.schema'

const routeApi = getRouteApi('/_app/purchasing/orders/$poId')

let lineSeq = 0
const emptyLine = (): PoFormValues['lines'][number] => ({
  id: `n${Date.now().toString(36)}${lineSeq++}`,
  ingredientId: '',
  qty: '' as unknown as number,
  unitPrice: '' as unknown as number,
})

export function PoEditorPage() {
  const { poId } = routeApi.useParams()
  const isNew = poId === 'new'
  const query = usePurchaseOrder(isNew ? undefined : poId)
  const options = useInventoryOptions()
  if ((!isNew && query.isPending) || options.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  if (!isNew && query.isError)
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <PoEditor key={poId} order={isNew ? null : (query.data ?? null)} options={options} />
}

function PoEditor({
  order,
  options,
}: {
  order: PurchaseOrderDetail | null
  options: InventoryOptions
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const search = routeApi.useSearch()
  const settings = useBoSettings().data
  const canCreate = usePermission('purchasing.create')
  const canEdit = usePermission('purchasing.edit')
  const canApprove = usePermission('purchasing.approve')
  const canReceive = usePermission(['purchasing.edit', 'inventory.create'], 'any')
  const save = useSavePurchaseOrder()
  const action = usePoAction()
  const [sending, setSending] = useState<'send' | 'resend' | null>(null)
  const [message, setMessage] = useState<PoMessage | null>(null)

  const editable = order ? order.status === 'draft' && canEdit : canCreate
  const defaults = useMemo<PoFormValues>(
    () =>
      order
        ? {
            supplierId: order.supplierId,
            storeId: order.storeId,
            expectedDate: order.expectedDate,
            notes: order.notes,
            lines: order.lines.map((l) => ({
              id: l.id,
              ingredientId: l.ingredientId,
              qty: l.qty,
              unitPrice: l.unitPrice,
            })),
          }
        : {
            supplierId: typeof search.supplier === 'string' ? search.supplier : '',
            storeId:
              options.stores.find((s) => s.kind === 'main')?.id ?? options.stores[0]?.id ?? '',
            expectedDate: toIsoDay(new Date(Date.now() + 86_400_000)),
            notes: '',
            lines: [emptyLine()],
          },
    [order], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const form = useForm<PoFormValues>({
    resolver: zodResolver(poFormSchema),
    defaultValues: defaults,
  })
  const lines = useFieldArray({ control: form.control, name: 'lines', keyName: 'key' })
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(defaults)
  }, [defaults]) // eslint-disable-line react-hooks/exhaustive-deps

  const supplierId = useWatch({ control: form.control, name: 'supplierId' })
  const watched = useWatch({ control: form.control, name: 'lines' }) ?? []
  const supplier = useSupplier(supplierId, Boolean(supplierId)).data?.supplier

  const vatRate = order?.vatRate ?? settings?.vatPercent ?? 5
  const totals = poTotals(
    watched.map((l) => ({ qty: parseQty(l.qty) || 0, unitPrice: parseQty(l.unitPrice) || 0 })),
    vatRate,
  )
  const threshold = settings?.poApprovalThreshold ?? 0
  const needsApproval = threshold > 0 && totals.total > threshold

  // The supplier's own ingredients first, everything else after
  const ingredientOptions = useMemo(() => {
    const own = t('bo.purchasing.editor.fromSupplier')
    return options.ingredientOptions
      .map((o) => {
        const ing = options.ingredient(o.value)
        return ing?.defaultSupplierId && ing.defaultSupplierId === supplierId
          ? { ...o, group: own }
          : o
      })
      .sort((a, b) => (a.group === own ? -1 : 0) - (b.group === own ? -1 : 0))
  }, [options, supplierId, t])

  const focusCell = (row: number, cell: 'ingredient' | 'qty' | 'price') =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-po-cell="${row}:${cell}"]`)?.focus(),
    )

  const persist = async (values: PoFormValues) => {
    const clean = { ...values, lines: values.lines.filter((l) => l.ingredientId) }
    const saved = await save.mutateAsync({ id: order?.id ?? null, values: clean })
    form.reset(clean)
    return saved
  }

  const onSave = form.handleSubmit(async (values) => {
    try {
      const saved = await persist(values)
      if (!order)
        void navigate({ to: '/purchasing/orders/$poId', params: { poId: saved.id }, replace: true })
    } catch (e) {
      applyFieldErrors(e, form.setError)
    }
  })

  const prepare = () =>
    form.setValue(
      'lines',
      form.getValues('lines').filter((l) => l.ingredientId),
    )

  const runSend = async (via: 'email' | 'whatsapp') => {
    const kind = sending
    setSending(null)
    if (kind === 'resend' && order) {
      // Errors are already shown as a toast by the mutation
      const r = await action.mutateAsync({ id: order.id, action: 'resend', via }).catch(() => null)
      if (r?.message) setMessage(r.message)
      return
    }
    prepare()
    await form.handleSubmit(async (values) => {
      try {
        const saved = order && !form.formState.isDirty ? order : await persist(values)
        const r = await action.mutateAsync({ id: saved.id, action: 'send', via })
        if (r.message) setMessage(r.message)
        if (!order)
          void navigate({
            to: '/purchasing/orders/$poId',
            params: { poId: saved.id },
            replace: true,
          })
      } catch (e) {
        applyFieldErrors(e, form.setError)
      }
    })()
  }

  const runAction = async (kind: 'approve' | 'reject' | 'cancel') => {
    if (!order) return
    if (kind !== 'approve') {
      const ok = await confirm({
        title: t(`bo.purchasing.editor.${kind}Title`, { number: order.number }),
        description: t(`bo.purchasing.editor.${kind}Description`),
        confirmLabel: t(`bo.purchasing.actions.${kind}`),
        destructive: kind === 'cancel',
      })
      if (!ok) return
    }
    const r = await action.mutateAsync({ id: order.id, action: kind }).catch(() => null)
    if (r?.message) setMessage(r.message)
  }

  const print = () => {
    const values = form.getValues()
    const rows = values.lines.filter((l) => l.ingredientId)
    printA4(
      <PrintSheet
        title={`${t('bo.purchasing.editor.printTitle')} ${order?.number ?? ''}`}
        subtitle={supplier ? `${f.localized(supplier)} · TRN ${supplier.trn}` : undefined}
        meta={[
          {
            label: t('bo.purchasing.columns.orderDate'),
            value: f.date(order?.orderDate ?? new Date()),
          },
          { label: t('bo.purchasing.columns.expectedDate'), value: f.date(values.expectedDate) },
          { label: t('bo.purchasing.columns.deliverTo'), value: options.storeName(values.storeId) },
          ...(supplier
            ? [{ label: t('bo.suppliers.fields.phone'), value: f.phone(supplier.phone) }]
            : []),
        ]}
        footer={values.notes || undefined}
      >
        <PrintTable
          head={[
            '#',
            t('bo.common.ingredient'),
            t('bo.common.qty'),
            t('bo.purchasing.editor.unitPrice'),
            t('bo.common.total'),
          ]}
          numeric={[2, 3, 4]}
          rows={rows.map((l, i) => {
            const ing = options.ingredient(l.ingredientId)
            const qty = parseQty(l.qty) || 0
            const price = parseQty(l.unitPrice) || 0
            return [
              String(i + 1),
              `${f.localized(ing)} (${ing?.sku ?? ''})`,
              ing ? f.qty(qty, ing.purchaseUnit) : String(qty),
              f.money(price),
              f.money(qty * price),
            ]
          })}
          foot={[
            ['', '', '', t('bo.purchasing.editor.subtotal'), f.money(totals.subtotal)],
            ['', '', '', t('bo.purchasing.editor.vat', { rate: vatRate }), f.money(totals.vat)],
            ['', '', '', t('bo.common.total'), f.money(totals.total)],
          ]}
        />
      </PrintSheet>,
    )
  }

  const linesError = form.formState.errors.lines
  const linesMessage = linesError?.message ?? linesError?.root?.message
  const status = order?.status ?? 'draft'
  const received = order?.lines.some((l) => l.receivedQty > 0) ?? false

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSave(e)} noValidate>
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              <span className={cn(order && 'font-mono')}>
                {order?.number ?? t('bo.purchasing.newOrder')}
              </span>
              {order && <StatusBadge domain="po" status={status} />}
            </span>
          }
          description={
            order
              ? t('bo.purchasing.editor.createdLine', {
                  name: order.createdByName,
                  date: f.dateTime(order.createdAt),
                })
              : t('bo.purchasing.editor.newDescription')
          }
          breadcrumbs={[
            { label: t('nav.purchasing'), to: '/purchasing' },
            { label: order?.number ?? t('bo.purchasing.newOrder') },
          ]}
          actions={
            <>
              <Button type="button" variant="ghost" asChild>
                <Link to="/purchasing">
                  <ArrowLeft className="rtl:rotate-180" />
                  {t('common.back')}
                </Link>
              </Button>
              <Button type="button" variant="outline" onClick={print}>
                <Printer />
                {t('bo.common.print')}
              </Button>
              {editable && (
                <>
                  <Button
                    type="submit"
                    variant="outline"
                    loading={save.isPending}
                    onClick={prepare}
                  >
                    <Save />
                    {t('bo.purchasing.editor.saveDraft')}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setSending('send')}
                    disabled={action.isPending}
                  >
                    <Send />
                    {needsApproval
                      ? t('bo.purchasing.editor.submitForApproval')
                      : t('bo.purchasing.actions.send')}
                  </Button>
                </>
              )}
              {status === 'pendingApproval' && canApprove && (
                <>
                  <Button type="button" variant="outline" onClick={() => void runAction('reject')}>
                    <Undo2 />
                    {t('bo.purchasing.actions.reject')}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void runAction('approve')}
                    loading={action.isPending}
                  >
                    <Check />
                    {t('bo.purchasing.actions.approve')}
                  </Button>
                </>
              )}
              {(status === 'sent' || status === 'partiallyReceived') && order && (
                <>
                  {canEdit && (
                    <Button type="button" variant="outline" onClick={() => setSending('resend')}>
                      <Send />
                      {t('bo.purchasing.actions.resend')}
                    </Button>
                  )}
                  {canReceive && (
                    <Button type="button" asChild>
                      <Link to="/purchasing/receipts/new" search={{ po: order.id }}>
                        <PackageCheck />
                        {t('bo.purchasing.actions.receive')}
                      </Link>
                    </Button>
                  )}
                </>
              )}
              {order && canEdit && !received && !['received', 'cancelled'].includes(status) && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => void runAction('cancel')}
                >
                  <Ban />
                  {t('bo.purchasing.actions.cancel')}
                </Button>
              )}
            </>
          }
        />

        {status === 'pendingApproval' && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              {t('bo.purchasing.editor.pendingBanner', { threshold: f.money(threshold) })}
              {!canApprove && ` ${t('bo.purchasing.editor.pendingWho')}`}
            </span>
          </div>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">
            <Card className="grid gap-4 p-5 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="supplierId"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel>{t('bo.common.supplier')}</FormLabel>
                    <FormControl>
                      <Combobox
                        value={field.value}
                        onChange={field.onChange}
                        options={options.supplierOptions}
                        disabled={!editable}
                        placeholder={t('bo.common.select')}
                        searchPlaceholder={t('bo.common.search')}
                        aria-invalid={Boolean(fieldState.error)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="storeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.purchasing.columns.deliverTo')}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={!editable}>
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
              <FormField
                control={form.control}
                name="expectedDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.purchasing.columns.expectedDate')}</FormLabel>
                    <FormControl>
                      <Input type="date" disabled={!editable} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Card>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-60">{t('bo.common.ingredient')}</TableHead>
                      <TableHead className="min-w-32">{t('bo.common.qty')}</TableHead>
                      {order && !editable && (
                        <TableHead className="text-end">
                          {t('bo.purchasing.editor.received')}
                        </TableHead>
                      )}
                      <TableHead className="min-w-36">
                        {t('bo.purchasing.editor.unitPrice')}
                      </TableHead>
                      <TableHead className="text-end">{t('bo.common.total')}</TableHead>
                      {editable && (
                        <TableHead className="w-10">
                          <span className="sr-only">{t('common.remove')}</span>
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.fields.map((row, index) => {
                      const line = watched[index]
                      const ing = options.ingredient(line?.ingredientId)
                      const qty = parseQty(line?.qty) || 0
                      const price = parseQty(line?.unitPrice) || 0
                      const errors = form.formState.errors.lines?.[index]
                      const orderLine = order?.lines.find((l) => l.id === line?.id)
                      const priceUp = ing && price > ing.lastPrice * 1.0001 && ing.lastPrice > 0
                      return (
                        <TableRow key={row.key} className="align-top">
                          <TableCell>
                            <Combobox
                              value={line?.ingredientId}
                              data-po-cell={`${index}:ingredient`}
                              disabled={!editable}
                              onChange={(id) => {
                                form.setValue(`lines.${index}.ingredientId`, id, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                })
                                const next = options.ingredient(id)
                                if (next) {
                                  form.setValue(`lines.${index}.unitPrice`, next.lastPrice, {
                                    shouldDirty: true,
                                  })
                                  if (!line?.qty)
                                    form.setValue(`lines.${index}.qty`, 1, { shouldDirty: true })
                                }
                              }}
                              onSelected={() => focusCell(index, 'qty')}
                              options={ingredientOptions}
                              placeholder={t('bo.common.select')}
                              searchPlaceholder={t('bo.common.search')}
                              aria-label={t('bo.common.ingredient')}
                              aria-invalid={Boolean(errors?.ingredientId)}
                            />
                            {ing && (
                              <p className="num mt-1 text-xs text-muted-foreground">
                                {t('bo.inventory.ingredient.factorHint', {
                                  pack: f.qty(1, ing.purchaseUnit, 0),
                                  qty: f.stockQty(ing.purchaseFactor, ing.baseUnit),
                                })}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <Input
                              data-po-cell={`${index}:qty`}
                              inputMode="decimal"
                              disabled={!editable}
                              value={line?.qty ?? ''}
                              aria-label={t('bo.common.qty')}
                              aria-invalid={Boolean(errors?.qty) || undefined}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                form.setValue(
                                  `lines.${index}.qty`,
                                  e.target.value as unknown as number,
                                  { shouldDirty: true },
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key !== 'Enter') return
                                e.preventDefault()
                                focusCell(index, 'price')
                              }}
                              trailing={
                                ing ? (
                                  <span className="text-xs">{f.unit(ing.purchaseUnit)}</span>
                                ) : undefined
                              }
                              className="num pe-14 text-end"
                            />
                          </TableCell>
                          {order && !editable && (
                            <TableCell className="num whitespace-nowrap pt-4 text-end">
                              {orderLine ? (
                                <span
                                  className={cn(
                                    orderLine.receivedQty >= orderLine.qty - 1e-6
                                      ? 'text-success'
                                      : 'text-muted-foreground',
                                  )}
                                >
                                  {f.num(orderLine.receivedQty)} / {f.num(orderLine.qty)}
                                </span>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                          )}
                          <TableCell>
                            <Input
                              data-po-cell={`${index}:price`}
                              inputMode="decimal"
                              disabled={!editable}
                              value={line?.unitPrice ?? ''}
                              aria-label={t('bo.purchasing.editor.unitPrice')}
                              aria-invalid={Boolean(errors?.unitPrice) || undefined}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                form.setValue(
                                  `lines.${index}.unitPrice`,
                                  e.target.value as unknown as number,
                                  { shouldDirty: true },
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key !== 'Enter') return
                                e.preventDefault()
                                if (index === lines.fields.length - 1) lines.append(emptyLine())
                                focusCell(index + 1, 'ingredient')
                              }}
                              trailing={<span className="text-xs">AED</span>}
                              className="num text-end"
                            />
                            {priceUp && editable && (
                              <p className="num mt-1 text-xs text-warning">
                                {t('bo.purchasing.editor.aboveLast', {
                                  price: f.money(ing.lastPrice),
                                })}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="num whitespace-nowrap pt-4 text-end font-medium">
                            {qty && price ? f.money(qty * price) : '—'}
                          </TableCell>
                          {editable && (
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
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
              {editable && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      lines.append(emptyLine())
                      focusCell(lines.fields.length, 'ingredient')
                    }}
                  >
                    <Plus />
                    {t('bo.transfers.addLine')}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {t('bo.purchasing.editor.keyboardHint')}
                  </span>
                </div>
              )}
              {linesMessage && (
                <p className="px-4 pb-3 text-sm font-medium text-destructive">{t(linesMessage)}</p>
              )}
            </Card>

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('bo.common.notes')}</FormLabel>
                  <FormControl>
                    <Textarea rows={2} maxLength={300} disabled={!editable} {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
          </div>

          <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
            <Card className="space-y-2 p-5 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">{t('bo.purchasing.editor.subtotal')}</span>
                <span className="num">{f.money(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  {t('bo.purchasing.editor.vat', { rate: vatRate })}
                </span>
                <span className="num">{f.money(totals.vat)}</span>
              </div>
              <div className="flex justify-between gap-3 border-t pt-2 text-base font-semibold">
                <span>{t('bo.common.total')}</span>
                <span className="num">{f.money(totals.total)}</span>
              </div>
              {editable && needsApproval && (
                <p className="flex items-start gap-2 pt-2 text-xs text-warning">
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                  {t('bo.purchasing.editor.approvalNote', { threshold: f.money(threshold) })}
                </p>
              )}
            </Card>
            {supplier && (
              <Card className="space-y-1 p-5 text-sm">
                <Link
                  to="/suppliers/$supplierId"
                  params={{ supplierId: supplier.id }}
                  className="font-semibold hover:underline"
                >
                  {f.localized(supplier)}
                </Link>
                <div className="text-muted-foreground">{supplier.contactName}</div>
                <div className="num text-muted-foreground" dir="ltr">
                  {f.phone(supplier.phone)}
                </div>
                <div className="text-muted-foreground">{supplier.email}</div>
                <div className="pt-1 text-xs text-muted-foreground">
                  {t(`bo.suppliers.terms.${supplier.paymentTerms}`)} ·{' '}
                  {t('bo.suppliers.columns.balance')} {f.money(supplier.balance)}
                </div>
              </Card>
            )}
            {order && order.receipts.length > 0 && (
              <Card className="p-5 text-sm">
                <h3 className="mb-2 font-semibold">{t('bo.purchasing.editor.receipts')}</h3>
                <ul className="space-y-1">
                  {order.receipts.map((g) => (
                    <li key={g.id} className="flex justify-between gap-2">
                      <Link
                        to="/purchasing/receipts"
                        search={{ q: g.number }}
                        className="font-mono hover:underline"
                      >
                        {g.number}
                      </Link>
                      <span className="text-muted-foreground">{f.date(g.receivedAt)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {order?.sentAt && (
              <p className="text-xs text-muted-foreground">
                {t('bo.purchasing.editor.sentLine', {
                  date: f.dateTime(order.sentAt),
                  via: t(`bo.purchasing.send.${order.sentVia ?? 'email'}`),
                })}
                {order.approvedByName &&
                  order.approvedAt &&
                  ` · ${t('bo.purchasing.editor.approvedLine', { name: order.approvedByName })}`}
              </p>
            )}
          </aside>
        </div>

        <SendDialog
          open={sending !== null}
          onOpenChange={(o) => !o && setSending(null)}
          needsApproval={sending === 'send' && needsApproval}
          email={supplier?.email}
          phone={supplier?.phone}
          defaultVia={order?.sentVia ?? 'email'}
          onSend={(via) => void runSend(via)}
        />
        <MessageDialog message={message} onClose={() => setMessage(null)} />
      </form>
    </Form>
  )
}

function SendDialog({
  open,
  onOpenChange,
  needsApproval,
  email,
  phone,
  defaultVia,
  onSend,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  needsApproval: boolean
  email?: string
  phone?: string
  defaultVia: 'email' | 'whatsapp'
  onSend: (via: 'email' | 'whatsapp') => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const [via, setVia] = useState(defaultVia)
  useEffect(() => {
    if (open) setVia(defaultVia)
  }, [open, defaultVia])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('bo.purchasing.send.title')}</DialogTitle>
          <DialogDescription>
            {needsApproval
              ? t('bo.purchasing.send.approvalFirst')
              : t('bo.purchasing.send.description')}
          </DialogDescription>
        </DialogHeader>
        <Segmented
          value={via}
          onChange={setVia}
          aria-label={t('bo.purchasing.send.via')}
          className="flex w-full [&>*]:flex-1"
          options={[
            { value: 'email', label: t('bo.purchasing.send.email'), icon: Mail },
            { value: 'whatsapp', label: t('bo.purchasing.send.whatsapp'), icon: MessageCircle },
          ]}
        />
        <p className="text-sm text-muted-foreground" dir="auto">
          {t('bo.purchasing.send.to', {
            to: via === 'email' ? (email ?? '—') : phone ? f.phone(phone) : '—',
          })}
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={() => onSend(via)}>
            <Send />
            {needsApproval
              ? t('bo.purchasing.editor.submitForApproval')
              : t('bo.purchasing.actions.send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The (mock) message that went to the supplier, ready to copy. */
function MessageDialog({ message, onClose }: { message: PoMessage | null; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={message !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('bo.purchasing.send.sentTitle')}</DialogTitle>
          <DialogDescription>
            {message &&
              t('bo.purchasing.send.sentDescription', {
                via: t(`bo.purchasing.send.${message.via}`),
                to: message.to,
              })}
          </DialogDescription>
        </DialogHeader>
        <pre
          className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs"
          dir="auto"
        >
          {message?.text}
        </pre>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void navigator.clipboard
                ?.writeText(message?.text ?? '')
                .then(() => toast.success(t('bo.purchasing.send.copied')))
                .catch(() => undefined)
            }
          >
            <Copy />
            {t('bo.purchasing.send.copy')}
          </Button>
          <Button type="button" onClick={onClose}>
            {t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
