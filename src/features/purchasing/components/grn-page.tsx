import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeft, PackageCheck, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Combobox } from '@/components/back-office/combobox'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { cn } from '@/lib/utils'
import { usePurchaseOrder, useReceiveGoods } from '../api/use-purchasing'
import { poTotals, priceChangePct } from '../lib/po-totals'
import {
  type GrnFormValues,
  grnFormSchema,
  type PurchaseOrderDetail,
} from '../schemas/purchasing.schema'

const routeApi = getRouteApi('/_app/purchasing/receipts/new')

/** Goods receipt: against an order (partial deliveries allowed) or a direct delivery. */
export function GrnPage() {
  const search = routeApi.useSearch()
  const poId = typeof search.po === 'string' ? search.po : undefined
  const po = usePurchaseOrder(poId)
  const options = useInventoryOptions()
  if ((poId && po.isPending) || options.isPending) return <Skeleton className="h-96 w-full" />
  if (poId && po.isError) return <ErrorState error={po.error} onRetry={() => void po.refetch()} />
  return <GrnForm key={poId ?? 'direct'} order={po.data ?? null} options={options} />
}

type Line = GrnFormValues['lines'][number]

function GrnForm({
  order,
  options,
}: {
  order: PurchaseOrderDetail | null
  options: InventoryOptions
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const navigate = useNavigate()
  const receive = useReceiveGoods()
  const vatRate = useBoSettings().data?.vatPercent ?? 5
  const [supplierId, setSupplierId] = useState(order?.supplierId ?? '')
  const [storeId, setStoreId] = useState(
    order?.storeId ??
      options.stores.find((s) => s.kind === 'main')?.id ??
      options.stores[0]?.id ??
      '',
  )
  const open = order ? ['sent', 'partiallyReceived'].includes(order.status) : true

  const initial = useMemo<Line[]>(
    () =>
      order
        ? order.lines
            .filter((l) => l.qty - l.receivedQty > 1e-6)
            .map((l) => ({
              poLineId: l.id,
              ingredientId: l.ingredientId,
              receivedQty: Math.round((l.qty - l.receivedQty) * 1000) / 1000,
              damagedQty: 0,
              unitPrice: l.unitPrice,
              expiryDate: null,
            }))
        : [],
    [order],
  )
  const form = useForm<GrnFormValues>({
    resolver: zodResolver(grnFormSchema),
    defaultValues: { supplierRef: '', note: '', lines: initial },
  })
  const lines = useFieldArray({ control: form.control, name: 'lines' })
  const watched = useWatch({ control: form.control, name: 'lines' }) ?? []

  useEffect(() => {
    if (!order && lines.fields.length === 0) lines.append(blankLine())
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const reference = (l: Line) => {
    if (l.poLineId) return order?.lines.find((x) => x.id === l.poLineId)?.unitPrice ?? null
    return options.ingredient(l.ingredientId)?.lastPrice ?? null
  }
  const totals = poTotals(
    watched.map((l) => ({
      qty: Math.max(0, (parseQty(l.receivedQty) || 0) - (parseQty(l.damagedQty) || 0)),
      unitPrice: parseQty(l.unitPrice) || 0,
    })),
    order?.vatRate ?? vatRate,
  )
  const priceDiffs = watched.filter((l) => {
    const ref = reference(l)
    const price = parseQty(l.unitPrice)
    return (
      ref !== null &&
      Number.isFinite(price) &&
      Math.abs(price - ref) > 0.004 &&
      (parseQty(l.receivedQty) || 0) > 0
    )
  }).length

  const focusRow = (row: number) =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-grn-row="${row}"]`)?.focus(),
    )

  const onSubmit = form.handleSubmit((values) => {
    if (!order && (!supplierId || !storeId)) {
      toast.error(t('bo.receipts.chooseSupplier'))
      return
    }
    receive.mutate(
      {
        ...values,
        lines: values.lines.filter((l) => l.ingredientId && l.receivedQty > 0),
        poId: order?.id ?? null,
        supplierId: order ? undefined : supplierId,
        storeId: order ? undefined : storeId,
      },
      {
        onSuccess: (r) => {
          if (r.priceChanges.length)
            toast.info(t('bo.receipts.priceChangesToast', { count: r.priceChanges.length }))
          if (order) void navigate({ to: '/purchasing/orders/$poId', params: { poId: order.id } })
          else void navigate({ to: '/purchasing/receipts' })
        },
        onError: (e) => applyFieldErrors(e, form.setError),
      },
    )
  })

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} noValidate>
        <PageHeader
          title={
            order
              ? t('bo.receipts.receiveOrder', { number: order.number })
              : t('bo.receipts.direct')
          }
          description={
            order
              ? `${f.pick(order.supplierNameEn, order.supplierNameAr)} · ${options.storeName(order.storeId)}`
              : t('bo.receipts.directDescription')
          }
          breadcrumbs={[
            { label: t('nav.purchasing'), to: '/purchasing' },
            { label: t('bo.purchasing.tabs.receipts'), to: '/purchasing/receipts' },
            { label: t('bo.receipts.new') },
          ]}
          actions={
            <>
              <Button type="button" variant="ghost" asChild>
                {order ? (
                  <Link to="/purchasing/orders/$poId" params={{ poId: order.id }}>
                    <ArrowLeft className="rtl:rotate-180" />
                    {t('common.back')}
                  </Link>
                ) : (
                  <Link to="/purchasing/receipts">
                    <ArrowLeft className="rtl:rotate-180" />
                    {t('common.back')}
                  </Link>
                )}
              </Button>
              <Button type="submit" loading={receive.isPending} disabled={!open}>
                <PackageCheck />
                {t('bo.receipts.post')}
              </Button>
            </>
          }
        />

        {!open && (
          <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            {t('bo.receipts.notOpen')}
          </p>
        )}

        <Card className="mb-6 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          {!order && (
            <>
              <div className="grid gap-1.5">
                <Label>{t('bo.common.supplier')}</Label>
                <Combobox
                  value={supplierId}
                  onChange={setSupplierId}
                  options={options.supplierOptions}
                  placeholder={t('bo.common.select')}
                  searchPlaceholder={t('bo.common.search')}
                  aria-label={t('bo.common.supplier')}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="grn-store">{t('bo.common.store')}</Label>
                <Select value={storeId} onValueChange={setStoreId}>
                  <SelectTrigger id="grn-store">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {options.storeOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          <FormField
            control={form.control}
            name="supplierRef"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('bo.receipts.supplierRef')}</FormLabel>
                <FormControl>
                  <Input placeholder={t('bo.receipts.supplierRefPlaceholder')} {...field} />
                </FormControl>
              </FormItem>
            )}
          />
          <div className="grid content-end gap-1 text-sm">
            <span className="text-xs text-muted-foreground">{t('bo.receipts.putAway')}</span>
            <span>{t('bo.receipts.putAwayHint')}</span>
          </div>
        </Card>

        <Card className="mb-6 overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-56">{t('bo.common.ingredient')}</TableHead>
                  {order && (
                    <TableHead className="text-end">{t('bo.receipts.outstanding')}</TableHead>
                  )}
                  <TableHead className="min-w-32">{t('bo.receipts.received')}</TableHead>
                  <TableHead className="min-w-28">{t('bo.receipts.damaged')}</TableHead>
                  <TableHead className="min-w-36">{t('bo.receipts.actualPrice')}</TableHead>
                  <TableHead className="min-w-40">{t('bo.receipts.expiry')}</TableHead>
                  <TableHead className="text-end">{t('bo.common.total')}</TableHead>
                  {!order && (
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
                  const poLine = order?.lines.find((l) => l.id === line?.poLineId)
                  const outstanding = poLine ? poLine.qty - poLine.receivedQty : null
                  const got = parseQty(line?.receivedQty) || 0
                  const damaged = parseQty(line?.damagedQty) || 0
                  const price = parseQty(line?.unitPrice)
                  const ref = line ? reference(line) : null
                  const pct =
                    ref !== null && Number.isFinite(price) ? priceChangePct(ref, price) : null
                  const priceChanged = pct !== null && Math.abs(pct) >= 0.1
                  const errors = form.formState.errors.lines?.[index]
                  const unit = ing ? f.unit(ing.purchaseUnit) : ''
                  return (
                    <TableRow
                      key={row.id}
                      className={cn('align-top', priceChanged && 'bg-warning/5')}
                    >
                      <TableCell>
                        {order ? (
                          <div className="pt-2 font-medium">
                            {f.localized(ing) || line?.ingredientId}
                          </div>
                        ) : (
                          <Combobox
                            value={line?.ingredientId}
                            onChange={(id) => {
                              form.setValue(`lines.${index}.ingredientId`, id)
                              const next = options.ingredient(id)
                              if (next) form.setValue(`lines.${index}.unitPrice`, next.lastPrice)
                            }}
                            onSelected={() => focusRow(index)}
                            options={options.ingredientOptions}
                            placeholder={t('bo.common.select')}
                            searchPlaceholder={t('bo.common.search')}
                            aria-label={t('bo.common.ingredient')}
                          />
                        )}
                      </TableCell>
                      {order && (
                        <TableCell className="num whitespace-nowrap pt-4 text-end text-muted-foreground">
                          {outstanding !== null ? `${f.num(outstanding)} ${unit}` : '—'}
                        </TableCell>
                      )}
                      <TableCell>
                        <Input
                          data-grn-row={index}
                          inputMode="decimal"
                          value={line?.receivedQty ?? ''}
                          aria-label={t('bo.receipts.received')}
                          aria-invalid={Boolean(errors?.receivedQty) || undefined}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            form.setValue(
                              `lines.${index}.receivedQty`,
                              e.target.value as unknown as number,
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter') return
                            e.preventDefault()
                            focusRow(index + 1)
                          }}
                          trailing={unit ? <span className="text-xs">{unit}</span> : undefined}
                          className="num text-end"
                        />
                        {outstanding !== null && got > 0 && got < outstanding - 1e-6 && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {t('bo.receipts.partial')}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input
                          inputMode="decimal"
                          value={line?.damagedQty ?? ''}
                          aria-label={t('bo.receipts.damaged')}
                          aria-invalid={Boolean(errors?.damagedQty) || damaged > got || undefined}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            form.setValue(
                              `lines.${index}.damagedQty`,
                              e.target.value as unknown as number,
                            )
                          }
                          className={cn('num text-end', damaged > 0 && 'border-warning')}
                        />
                        {errors?.damagedQty?.message && (
                          <p className="mt-1 text-xs text-destructive">
                            {t(errors.damagedQty.message)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input
                          inputMode="decimal"
                          value={line?.unitPrice ?? ''}
                          aria-label={t('bo.receipts.actualPrice')}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            form.setValue(
                              `lines.${index}.unitPrice`,
                              e.target.value as unknown as number,
                            )
                          }
                          trailing={<span className="text-xs">AED</span>}
                          className={cn('num text-end', priceChanged && 'border-warning')}
                        />
                        {priceChanged && ref !== null && (
                          <p
                            className={cn(
                              'num mt-1 flex items-center gap-1 text-xs',
                              pct! > 0 ? 'text-destructive' : 'text-success',
                            )}
                          >
                            <AlertTriangle className="size-3" />
                            {t(order ? 'bo.receipts.vsPo' : 'bo.receipts.vsLast', {
                              pct: `${pct! > 0 ? '+' : ''}${f.pct(pct)}`,
                              price: f.money(ref),
                            })}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="date"
                          value={line?.expiryDate ?? ''}
                          aria-label={t('bo.receipts.expiry')}
                          onChange={(e) =>
                            form.setValue(`lines.${index}.expiryDate`, e.target.value || null)
                          }
                        />
                        {!line?.expiryDate && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {t('bo.receipts.expiryAuto')}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap pt-4 text-end font-medium">
                        {Number.isFinite(price) && got > 0
                          ? f.money(Math.max(0, got - damaged) * price)
                          : '—'}
                      </TableCell>
                      {!order && (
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
          {!order && (
            <div className="border-t p-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => lines.append(blankLine())}
              >
                <Plus />
                {t('bo.transfers.addLine')}
              </Button>
            </div>
          )}
        </Card>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <FormField
            control={form.control}
            name="note"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('bo.common.note')}</FormLabel>
                <FormControl>
                  <Textarea rows={3} maxLength={300} {...field} />
                </FormControl>
              </FormItem>
            )}
          />
          <Card className="space-y-2 p-5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{t('bo.purchasing.editor.subtotal')}</span>
              <span className="num">{f.money(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">
                {t('bo.purchasing.editor.vat', { rate: order?.vatRate ?? vatRate })}
              </span>
              <span className="num">{f.money(totals.vat)}</span>
            </div>
            <div className="flex justify-between gap-3 border-t pt-2 text-base font-semibold">
              <span>{t('bo.common.total')}</span>
              <span className="num">{f.money(totals.total)}</span>
            </div>
            {priceDiffs > 0 && (
              <Badge variant="warning" className="mt-1">
                {t('bo.receipts.priceDiffs', { count: priceDiffs })}
              </Badge>
            )}
            <p className="pt-1 text-xs text-muted-foreground">{t('bo.receipts.wacHint')}</p>
          </Card>
        </div>
      </form>
    </Form>
  )
}

const blankLine = (): Line => ({
  poLineId: null,
  ingredientId: '',
  receivedQty: '' as unknown as number,
  damagedQty: 0,
  unitPrice: '' as unknown as number,
  expiryDate: null,
})
