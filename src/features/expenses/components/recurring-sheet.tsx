import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarClock, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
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
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { todayIso } from '@/features/accounting/components/finance-ui'
import { applyFieldErrors, onBoError } from '@/features/inventory/api/bo-cache'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { usePermission } from '@/hooks/use-permission'
import {
  useDeleteRecurring,
  useRecurringExpenses,
  useRunRecurring,
  useSaveRecurring,
} from '../api/use-expenses'
import {
  EXPENSE_CATEGORIES,
  EXPENSE_METHODS,
  PAID_FROM,
  type RecurringExpense,
  type RecurringFormValues,
  recurringFormSchema,
  type RecurringPayload,
} from '../schemas/expense.schema'

const toPayload = (r: RecurringExpense): RecurringPayload => ({
  branchId: r.branchId,
  category: r.category,
  description: r.description,
  vendor: r.vendor,
  amount: r.amount,
  vatRate: r.vatRate,
  method: r.method,
  paidFrom: r.paidFrom,
  dayOfMonth: r.dayOfMonth,
  active: r.active,
})

/** Rent, utilities and other bills booked every month on a fixed day. */
export function RecurringSheet({
  open,
  onOpenChange,
  defaultBranchId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultBranchId: string | null
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const list = useRecurringExpenses()
  const branches = useBranchOptions({ enabled: open })
  const save = useSaveRecurring()
  const remove = useDeleteRecurring()
  const run = useRunRecurring()
  const confirm = useConfirm()
  const canEdit = usePermission('expenses.edit')
  const [editing, setEditing] = useState<RecurringExpense | 'new' | null>(null)
  const today = todayIso()
  const due = (list.data ?? []).filter((r) => r.active && r.nextDate <= today)
  const branchName = (id: string) => {
    const b = branches.data?.find((x) => x.id === id)
    return b ? f.localized(b) : id
  }

  const generate = () =>
    run.mutate(undefined, {
      onSuccess: (r) =>
        toast.success(t('fin.recurring.generated', { count: r.created, total: f.money(r.total) })),
      onError: onBoError,
    })

  const onDelete = async (r: RecurringExpense) => {
    const ok = await confirm({
      title: t('fin.recurring.deleteTitle'),
      description: t('fin.recurring.deleteDescription', { name: r.description }),
      confirmLabel: t('common.delete'),
      destructive: true,
    })
    if (ok)
      remove.mutate(r.id, {
        onSuccess: () => toast.success(t('fin.recurring.deleted')),
        onError: onBoError,
      })
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t('fin.recurring.title')}</SheetTitle>
          <SheetDescription>{t('fin.recurring.description')}</SheetDescription>
        </SheetHeader>
        <SheetBody className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Can permission="expenses.create">
              <Button variant="outline" size="sm" onClick={() => setEditing('new')}>
                <Plus />
                {t('fin.recurring.add')}
              </Button>
            </Can>
            <Can permission="expenses.create">
              <Button
                size="sm"
                onClick={generate}
                loading={run.isPending}
                disabled={due.length === 0}
              >
                {!run.isPending && <Play />}
                {t('fin.recurring.generate', { count: due.length })}
              </Button>
            </Can>
          </div>

          {list.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : list.isError ? (
            <ErrorState compact error={list.error} onRetry={() => void list.refetch()} />
          ) : list.data.length === 0 ? (
            <EmptyState compact icon={Repeat} title={t('fin.recurring.empty')} />
          ) : (
            <ul className="divide-y rounded-lg border">
              {list.data.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{r.description}</span>
                      <Badge variant="outline" className="font-normal">
                        {t(`fin.expenseCategory.${r.category}`)}
                      </Badge>
                      {r.active && r.nextDate <= today && (
                        <Badge
                          variant="outline"
                          className="border-warning/50 bg-warning/10 font-normal"
                        >
                          {t('fin.recurring.due')}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span>{branchName(r.branchId)}</span>
                      <span>{r.vendor}</span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3" aria-hidden />
                        {t('fin.recurring.next', { date: f.date(r.nextDate) })}
                      </span>
                    </div>
                  </div>
                  <span className="num whitespace-nowrap text-sm font-medium">
                    {f.money(r.amount)}
                  </span>
                  <Switch
                    checked={r.active}
                    disabled={!canEdit || save.isPending}
                    aria-label={t('fin.recurring.activeLabel', { name: r.description })}
                    onCheckedChange={(active) =>
                      save.mutate(
                        { id: r.id, payload: { ...toPayload(r), active } },
                        { onError: onBoError },
                      )
                    }
                  />
                  <Can permission="expenses.edit">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={t('common.edit')}
                      onClick={() => setEditing(r)}
                    >
                      <Pencil />
                    </Button>
                  </Can>
                  <Can permission="expenses.delete">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive"
                      aria-label={t('common.delete')}
                      onClick={() => void onDelete(r)}
                    >
                      <Trash2 />
                    </Button>
                  </Can>
                </li>
              ))}
            </ul>
          )}
        </SheetBody>
      </SheetContent>
      <RecurringDialog
        value={editing}
        onClose={() => setEditing(null)}
        defaultBranchId={defaultBranchId}
      />
    </Sheet>
  )
}

function RecurringDialog({
  value,
  onClose,
  defaultBranchId,
}: {
  value: RecurringExpense | 'new' | null
  onClose: () => void
  defaultBranchId: string | null
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const branches = useBranchOptions({ enabled: value !== null })
  const save = useSaveRecurring()
  const form = useForm<RecurringFormValues>({ resolver: zodResolver(recurringFormSchema) })
  const active = (branches.data ?? []).filter((b) => b.status === 'active')
  const existing = value && value !== 'new' ? value : null

  useEffect(() => {
    if (!value) return
    form.reset(
      existing
        ? toPayload(existing)
        : {
            branchId: defaultBranchId ?? active[0]?.id ?? '',
            category: 'rent',
            description: '',
            vendor: '',
            amount: '' as unknown as number,
            vatRate: 5,
            method: 'bankTransfer',
            paidFrom: 'bank',
            dayOfMonth: 1,
            active: true,
          },
    )
  }, [value, branches.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: existing?.id ?? null, payload: recurringFormSchema.parse(values) },
      {
        onSuccess: () => {
          toast.success(t('fin.recurring.saved'))
          onClose()
        },
        onError: (e) => {
          if (!applyFieldErrors(e, form.setError)) onBoError(e)
        },
      },
    ),
  )

  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>
                {existing ? t('fin.recurring.edit') : t('fin.recurring.add')}
              </DialogTitle>
              <DialogDescription>{t('fin.recurring.formDescription')}</DialogDescription>
            </DialogHeader>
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
                        {active.map((b) => (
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
                  </FormItem>
                )}
              />
            </div>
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
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.recurring.amountExVat')}</FormLabel>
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
              <FormField
                control={form.control}
                name="dayOfMonth"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.recurring.dayOfMonth')}</FormLabel>
                    <FormControl>
                      <Input
                        inputMode="numeric"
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
                    <Select value={field.value} onValueChange={field.onChange}>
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
              name="active"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <FormLabel className="font-normal">{t('fin.recurring.active')}</FormLabel>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
