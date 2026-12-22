import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { ImageUpload } from '@/components/shared/image-upload'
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
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { todayIso } from '@/features/accounting/components/finance-ui'
import { applyFieldErrors, onBoError } from '@/features/inventory/api/bo-cache'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useSaveExpense } from '../api/use-expenses'
import {
  EXPENSE_CATEGORIES,
  EXPENSE_METHODS,
  type ExpenseFormValues,
  expenseFormSchema,
  type ExpenseRow,
  PAID_FROM,
  splitVat,
} from '../schemas/expense.schema'

/** Quick add / edit of an expense, with the receipt photo and VAT split. */
export function ExpenseSheet({
  open,
  onOpenChange,
  expense,
  defaultBranchId,
  defaultVatRate = 5,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  expense: ExpenseRow | null
  defaultBranchId: string | null
  defaultVatRate?: number
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const branches = useBranchOptions({ enabled: open })
  const save = useSaveExpense()
  const form = useForm<ExpenseFormValues>({ resolver: zodResolver(expenseFormSchema) })
  const activeBranches = (branches.data ?? []).filter((b) => b.status === 'active')

  useEffect(() => {
    if (!open) return
    form.reset(
      expense
        ? {
            branchId: expense.branchId,
            category: expense.category,
            description: expense.description,
            vendor: expense.vendor,
            amount: expense.total,
            amountIncludesVat: true,
            vatRate: expense.vatRate,
            method: expense.method,
            paidFrom: expense.paidFrom,
            date: expense.date,
            receipt: expense.receipt,
            note: expense.note,
          }
        : {
            branchId: defaultBranchId ?? activeBranches[0]?.id ?? '',
            category: 'other',
            description: '',
            vendor: '',
            amount: '' as unknown as number,
            amountIncludesVat: true,
            vatRate: defaultVatRate,
            method: 'cash',
            paidFrom: 'cashDrawer',
            date: todayIso(),
            receipt: null,
            note: '',
          },
    )
  }, [open, expense, branches.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const [amount, includes, rate, method] = useWatch({
    control: form.control,
    name: ['amount', 'amountIncludesVat', 'vatRate', 'method'],
  })
  const amountNum = Number(amount)
  const split =
    Number.isFinite(amountNum) && amountNum > 0
      ? splitVat(amountNum, Number(rate) || 0, Boolean(includes))
      : null

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: expense?.id ?? null, payload: expenseFormSchema.parse(values) },
      {
        onSuccess: (row) => {
          toast.success(
            t(expense ? 'fin.expenses.updated' : 'fin.expenses.created', { number: row.number }),
          )
          onOpenChange(false)
        },
        onError: (e) => {
          if (!applyFieldErrors(e, form.setError)) onBoError(e)
        },
      },
    ),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>
                {expense
                  ? t('fin.expenses.editTitle', { number: expense.number })
                  : t('fin.expenses.add')}
              </SheetTitle>
              <SheetDescription>{t('fin.expenses.formDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="branchId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.common.branch')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={t('fin.common.select')} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {activeBranches.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {f.localized(b)}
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
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.common.date')}</FormLabel>
                      <FormControl>
                        <Input type="date" className="num" max={todayIso()} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.expenses.category')}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {EXPENSE_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {t(`fin.expenseCategory.${c}`)}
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
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.common.description')}</FormLabel>
                    <FormControl>
                      <Input maxLength={120} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="vendor"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.expenses.vendor')}</FormLabel>
                    <FormControl>
                      <Input maxLength={80} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel>{t('fin.common.amount')}</FormLabel>
                      <FormControl>
                        <Input
                          inputMode="decimal"
                          className="num text-end"
                          aria-invalid={Boolean(fieldState.error) || undefined}
                          value={field.value ?? ''}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="vatRate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.common.vatRate')}</FormLabel>
                      <FormControl>
                        <Input
                          inputMode="decimal"
                          className="num text-end"
                          value={field.value ?? ''}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="amountIncludesVat"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-3 rounded-lg border px-3 py-2">
                    <FormLabel className="font-normal">{t('fin.expenses.includesVat')}</FormLabel>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
              {split && (
                <dl
                  className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-3 text-sm"
                  aria-live="polite"
                >
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('fin.common.net')}</dt>
                    <dd className="num font-medium">{f.money(split.amount)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('fin.common.vat')}</dt>
                    <dd className="num font-medium">{f.money(split.vat)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('fin.common.total')}</dt>
                    <dd className="num font-semibold">{f.money(split.total)}</dd>
                  </div>
                </dl>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="method"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.expenses.method')}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          field.onChange(v)
                          form.setValue('paidFrom', v === 'cash' ? 'cashDrawer' : 'bank')
                        }}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {EXPENSE_METHODS.map((m) => (
                            <SelectItem key={m} value={m}>
                              {t(`fin.method.${m}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="paidFrom"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.expenses.paidFrom')}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={method !== 'cash'}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {PAID_FROM.map((p) => (
                            <SelectItem key={p} value={p}>
                              {t(`fin.paidFrom.${p}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="receipt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.expenses.receipt')}</FormLabel>
                    <ImageUpload
                      value={field.value}
                      onChange={field.onChange}
                      shape="square"
                      maxSize={640}
                      hint={t('fin.expenses.receiptHint')}
                    />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.common.note')}</FormLabel>
                    <FormControl>
                      <Textarea rows={2} maxLength={300} {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {t('common.save')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
