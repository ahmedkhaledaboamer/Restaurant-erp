import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Combobox } from '@/components/back-office/combobox'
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
import { applyFieldErrors, onBoError } from '@/features/inventory/api/bo-cache'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { cn } from '@/lib/utils'
import { useAccounts, useCreateJournal } from '../api/use-accounting'
import { journalTotals } from '../lib/journal'
import { type JournalFormValues, journalFormSchema } from '../schemas/accounting.schema'
import { todayIso } from './finance-ui'

const NONE = '__none'
const blankLine = () => ({
  accountId: '',
  debit: '' as unknown as number,
  credit: '' as unknown as number,
  memo: '',
})

/** Manual journal entry: debits must equal credits before it can be posted. */
export function JournalEntrySheet({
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
  const accounts = useAccounts()
  const branches = useBranchOptions({ enabled: open })
  const create = useCreateJournal()
  const form = useForm<JournalFormValues>({ resolver: zodResolver(journalFormSchema) })
  const lines = useFieldArray({ control: form.control, name: 'lines' })

  useEffect(() => {
    if (!open) return
    form.reset({
      date: todayIso(),
      memo: '',
      branchId: defaultBranchId,
      lines: [blankLine(), blankLine()],
    })
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const options = useMemo(
    () =>
      (accounts.data ?? [])
        .filter((a) => !a.isGroup && a.active)
        .map((a) => ({
          value: a.id,
          label: `${a.code} · ${f.localized(a)}`,
          hint: t(`fin.accountType.${a.type}`),
          keywords: [a.code, a.nameEn, a.nameAr],
        })),
    [accounts.data, f, t],
  )

  const watched = useWatch({ control: form.control, name: 'lines' }) ?? []
  const totals = journalTotals(watched)
  const balanced = totals.difference === 0 && totals.debit > 0
  const linesError =
    form.formState.errors.lines?.root?.message ?? form.formState.errors.lines?.message

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(journalFormSchema.parse(values), {
      onSuccess: (entry) => {
        toast.success(t('fin.journal.posted', { number: entry.number }))
        onOpenChange(false)
      },
      onError: (e) => {
        if (!applyFieldErrors(e, form.setError)) onBoError(e)
      },
    }),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-3xl">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{t('fin.journal.new')}</SheetTitle>
              <SheetDescription>{t('fin.journal.newDescription')}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[10rem_12rem_1fr]">
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.common.date')}</FormLabel>
                      <FormControl>
                        <Input type="date" className="num" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="branchId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.common.branch')}</FormLabel>
                      <Select
                        value={field.value ?? NONE}
                        onValueChange={(v) => field.onChange(v === NONE ? null : v)}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={NONE}>{t('fin.common.company')}</SelectItem>
                          {(branches.data ?? []).map((b) => (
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
                  name="memo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.journal.memo')}</FormLabel>
                      <FormControl>
                        <Input maxLength={200} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-2 py-2 text-start font-medium">
                        {t('fin.journal.account')}
                      </th>
                      <th className="w-32 px-2 py-2 text-end font-medium">
                        {t('fin.common.debit')}
                      </th>
                      <th className="w-32 px-2 py-2 text-end font-medium">
                        {t('fin.common.credit')}
                      </th>
                      <th className="px-2 py-2 text-start font-medium">
                        {t('fin.journal.lineMemo')}
                      </th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {lines.fields.map((line, i) => (
                      <tr key={line.id} className="align-top">
                        <td className="min-w-56 px-2 py-1.5">
                          <FormField
                            control={form.control}
                            name={`lines.${i}.accountId`}
                            render={({ field, fieldState }) => (
                              <FormItem>
                                <FormControl>
                                  <Combobox
                                    value={field.value}
                                    onChange={field.onChange}
                                    options={options}
                                    placeholder={t('fin.journal.chooseAccount')}
                                    searchPlaceholder={t('fin.accounts.search')}
                                    aria-label={t('fin.journal.lineAccount', { n: i + 1 })}
                                    aria-invalid={Boolean(fieldState.error)}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </td>
                        {(['debit', 'credit'] as const).map((side) => (
                          <td key={side} className="px-2 py-1.5">
                            <FormField
                              control={form.control}
                              name={`lines.${i}.${side}`}
                              render={({ field, fieldState }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input
                                      inputMode="decimal"
                                      className="num text-end"
                                      aria-label={t(
                                        `fin.journal.line${side === 'debit' ? 'Debit' : 'Credit'}`,
                                        { n: i + 1 },
                                      )}
                                      aria-invalid={Boolean(fieldState.error) || undefined}
                                      value={field.value ?? ''}
                                      onChange={(e) => {
                                        field.onChange(e)
                                        // One side per line: typing a debit clears the credit
                                        if (e.target.value)
                                          form.setValue(
                                            `lines.${i}.${side === 'debit' ? 'credit' : 'debit'}`,
                                            '' as unknown as number,
                                          )
                                      }}
                                    />
                                  </FormControl>
                                  {side === 'debit' && <FormMessage />}
                                </FormItem>
                              )}
                            />
                          </td>
                        ))}
                        <td className="px-2 py-1.5">
                          <FormField
                            control={form.control}
                            name={`lines.${i}.memo`}
                            render={({ field }) => (
                              <FormItem>
                                <FormControl>
                                  <Input
                                    maxLength={120}
                                    aria-label={t('fin.journal.lineMemo')}
                                    {...field}
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground"
                            disabled={lines.fields.length <= 2}
                            aria-label={t('fin.journal.removeLine', { n: i + 1 })}
                            onClick={() => lines.remove(i)}
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t bg-muted/20 text-sm font-semibold">
                    <tr>
                      <td className="px-2 py-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => lines.append(blankLine())}
                        >
                          <Plus />
                          {t('fin.journal.addLine')}
                        </Button>
                      </td>
                      <td className="num px-3 py-2 text-end">{f.money(totals.debit)}</td>
                      <td className="num px-3 py-2 text-end">{f.money(totals.credit)}</td>
                      <td colSpan={2} className="px-2 py-2">
                        <span
                          role="status"
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs font-medium',
                            balanced ? 'text-success' : 'text-destructive',
                          )}
                        >
                          {balanced ? (
                            <>
                              <CheckCircle2 className="size-4" aria-hidden />
                              {t('fin.journal.balanced')}
                            </>
                          ) : (
                            <>
                              <TriangleAlert className="size-4" aria-hidden />
                              {t('fin.journal.outBy', {
                                amount: f.money(Math.abs(totals.difference)),
                              })}
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {linesError && (
                <p className="text-sm font-medium text-destructive" role="alert">
                  {t(linesError)}
                </p>
              )}
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending}>
                {t('fin.journal.post')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
