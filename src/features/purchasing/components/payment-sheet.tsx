import { zodResolver } from '@hookform/resolvers/zod'
import { Banknote, Building2, FileCheck2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Combobox } from '@/components/back-office/combobox'
import { Segmented } from '@/components/back-office/segmented'
import { StatusBadge } from '@/components/back-office/status-badge'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import { parseQty } from '@/features/inventory/components/qty-unit-input'
import { toIsoDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCreatePayment, useInvoices } from '../api/use-purchasing'
import { type PaymentFormValues, paymentFormSchema } from '../schemas/purchasing.schema'

/** Pay one or more open invoices of a supplier (cash, bank transfer or cheque). */
export function PaymentSheet({
  open,
  onOpenChange,
  supplierId: initialSupplier,
  invoiceId,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  supplierId?: string
  invoiceId?: string
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const options = useInventoryOptions(open)
  const create = useCreatePayment()
  const [supplierId, setSupplierId] = useState(initialSupplier ?? '')
  const form = useForm<PaymentFormValues>({ resolver: zodResolver(paymentFormSchema) })

  useEffect(() => {
    if (!open) return
    setSupplierId(initialSupplier ?? '')
  }, [open, initialSupplier])

  const invoices = useInvoices(
    {
      page: 1,
      pageSize: 100,
      sort: [{ id: 'dueDate', desc: false }],
      filters: { supplier: [supplierId], status: ['unpaid', 'partiallyPaid', 'overdue'] },
    },
    open && Boolean(supplierId),
  )
  const list = invoices.data?.data ?? []

  useEffect(() => {
    if (!open) return
    form.reset({
      supplierId,
      date: toIsoDay(new Date()),
      method: 'bankTransfer',
      reference: '',
      allocations: list.map((i) => ({
        invoiceId: i.id,
        amount: i.id === invoiceId ? i.balance : 0,
      })),
    })
  }, [open, supplierId, invoices.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const allocations = useWatch({ control: form.control, name: 'allocations' }) ?? []
  const total = allocations.reduce((s, a) => s + (parseQty(a.amount) || 0), 0)
  const allocError = form.formState.errors.allocations
  const allocMessage = allocError?.message ?? allocError?.root?.message

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: () => onOpenChange(false),
      onError: (e) => applyFieldErrors(e, form.setError),
    }),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-2xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{t('bo.payments.new')}</SheetTitle>
              <SheetDescription>{t('bo.payments.newDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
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
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.common.date')}</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="method"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.payments.columns.method')}</FormLabel>
                      <div>
                        <Segmented
                          value={field.value}
                          onChange={field.onChange}
                          aria-label={t('bo.payments.columns.method')}
                          options={[
                            { value: 'cash', label: t('bo.payments.methods.cash'), icon: Banknote },
                            {
                              value: 'bankTransfer',
                              label: t('bo.payments.methods.bankTransfer'),
                              icon: Building2,
                            },
                            {
                              value: 'cheque',
                              label: t('bo.payments.methods.cheque'),
                              icon: FileCheck2,
                            },
                          ]}
                        />
                      </div>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="reference"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('bo.payments.reference')}</FormLabel>
                      <FormControl>
                        <Input placeholder={t('bo.payments.referencePlaceholder')} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              {!supplierId ? (
                <p className="rounded-lg bg-muted/50 p-4 text-sm text-muted-foreground">
                  {t('bo.payments.pickSupplier')}
                </p>
              ) : invoices.isPending ? (
                <Skeleton className="h-40 w-full" />
              ) : list.length === 0 ? (
                <p className="rounded-lg bg-muted/50 p-4 text-sm text-muted-foreground">
                  {t('bo.payments.noOpenInvoices')}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('bo.invoices.columns.number')}</TableHead>
                        <TableHead>{t('bo.invoices.columns.dueDate')}</TableHead>
                        <TableHead className="text-end">
                          {t('bo.invoices.columns.balance')}
                        </TableHead>
                        <TableHead className="min-w-40">
                          {t('bo.payments.columns.amount')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {list.map((inv, index) => {
                        const amount = parseQty(allocations[index]?.amount) || 0
                        const tooMuch = amount > inv.balance + 0.004
                        const error = form.formState.errors.allocations?.[index]?.amount
                        return (
                          <TableRow key={inv.id}>
                            <TableCell>
                              <div className="font-mono text-sm">{inv.number}</div>
                              <StatusBadge domain="invoice" status={inv.status} />
                            </TableCell>
                            <TableCell
                              className={cn(
                                'whitespace-nowrap',
                                inv.status === 'overdue' && 'text-destructive',
                              )}
                            >
                              {f.date(inv.dueDate)}
                            </TableCell>
                            <TableCell className="num whitespace-nowrap text-end">
                              {f.money(inv.balance)}
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1.5">
                                <Input
                                  inputMode="decimal"
                                  value={allocations[index]?.amount ?? ''}
                                  aria-label={t('bo.payments.amountFor', { number: inv.number })}
                                  aria-invalid={tooMuch || Boolean(error) || undefined}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    form.setValue(
                                      `allocations.${index}.amount`,
                                      e.target.value as unknown as number,
                                    )
                                  }
                                  className="num text-end"
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-10"
                                  onClick={() =>
                                    form.setValue(`allocations.${index}.amount`, inv.balance)
                                  }
                                >
                                  {t('bo.payments.full')}
                                </Button>
                              </div>
                              {(tooMuch || error?.message) && (
                                <p className="mt-1 text-xs text-destructive">
                                  {t(error?.message ?? 'validation.aboveBalance')}
                                </p>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
              {allocMessage && (
                <p className="text-sm font-medium text-destructive">{t(allocMessage)}</p>
              )}
            </SheetBody>
            <SheetFooter className="items-center">
              <span className="me-auto text-sm">
                {t('bo.payments.totalLine')}{' '}
                <span className="num font-semibold">{f.money(total)}</span>
              </span>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending} disabled={!supplierId || total <= 0}>
                {t('bo.payments.submit')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
