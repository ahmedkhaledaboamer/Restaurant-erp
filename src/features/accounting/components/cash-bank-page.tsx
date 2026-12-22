import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeftRight, Banknote, CreditCard, Landmark, PiggyBank, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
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
import { applyFieldErrors, onBoError } from '@/features/inventory/api/bo-cache'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { cn } from '@/lib/utils'
import { useCashBank, useDeposit, useTransfer } from '../api/use-accounting'
import {
  type CashAccountRow,
  type DepositFormValues,
  depositFormSchema,
  type TransferFormValues,
  transferFormSchema,
  type UndepositedShift,
} from '../schemas/accounting.schema'
import { AccountingTabs, todayIso, useActiveBranch } from './finance-ui'

const NONE = '__none'
const KIND_ICON = { cash: Wallet, bank: Landmark, clearing: CreditCard } as const

/** Cash drawers, card / gateway clearing and bank balances; shift cash waiting for the bank. */
export function CashBankPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const branchId = useActiveBranch()
  const data = useCashBank(branchId)
  const branches = useBranchOptions()
  const [selected, setSelected] = useState<string[]>([])
  const [depositOpen, setDepositOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)

  const branchName = (id: string) => {
    const b = branches.data?.find((x) => x.id === id)
    return b ? f.localized(b) : id
  }
  const shifts = useMemo(() => data.data?.undeposited ?? [], [data.data])
  const chosen = shifts.filter((s) => selected.includes(s.shiftId))
  const chosenBranch = chosen[0]?.branchId ?? null
  const total = chosen.reduce((s, x) => s + x.amount, 0)

  useEffect(() => {
    // Drop selections that were deposited elsewhere
    setSelected((cur) => cur.filter((id) => shifts.some((s) => s.shiftId === id)))
  }, [shifts])

  const toggle = (s: UndepositedShift) =>
    setSelected((cur) =>
      cur.includes(s.shiftId)
        ? cur.filter((id) => id !== s.shiftId)
        : chosenBranch && chosenBranch !== s.branchId
          ? [s.shiftId]
          : [...cur, s.shiftId],
    )

  return (
    <>
      <PageHeader
        title={t('nav.accounting')}
        description={t('fin.cash.description')}
        breadcrumbs={[
          { label: t('nav.accounting'), to: '/accounting' },
          { label: t('fin.tabs.cashBank') },
        ]}
        actions={
          <Can permission="accounting.create">
            <Button variant="outline" onClick={() => setTransferOpen(true)}>
              <ArrowLeftRight />
              {t('fin.cash.transfer')}
            </Button>
          </Can>
        }
      >
        <AccountingTabs active="cashBank" />
      </PageHeader>

      {data.isError ? (
        <Card>
          <ErrorState error={data.error} onRetry={() => void data.refetch()} />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.isPending
              ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-36 w-full" />)
              : data.data.accounts.map((a) => (
                  <AccountCard key={a.accountId} account={a} branchName={branchName} />
                ))}
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div>
                <h2 className="text-base font-semibold">{t('fin.cash.undepositedTitle')}</h2>
                <p className="text-sm text-muted-foreground">{t('fin.cash.undepositedHint')}</p>
              </div>
              <Can permission="accounting.create">
                <Button disabled={chosen.length === 0} onClick={() => setDepositOpen(true)}>
                  <PiggyBank />
                  {chosen.length
                    ? t('fin.cash.depositSelected', { amount: f.money(total) })
                    : t('fin.cash.deposit')}
                </Button>
              </Can>
            </div>
            {data.isPending ? (
              <div className="space-y-2 p-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : shifts.length === 0 ? (
              <EmptyState compact icon={Banknote} title={t('fin.cash.allDeposited')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" aria-label={t('fin.cash.undepositedTitle')}>
                  <thead className="bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="w-10 px-3 py-2">
                        <span className="sr-only">{t('common.selectAll')}</span>
                      </th>
                      <th className="px-3 py-2 text-start font-medium">{t('fin.cash.shift')}</th>
                      <th className="px-3 py-2 text-start font-medium">{t('fin.common.branch')}</th>
                      <th className="px-3 py-2 text-start font-medium">{t('fin.cash.cashier')}</th>
                      <th className="px-3 py-2 text-start font-medium">{t('fin.cash.closedAt')}</th>
                      <th className="px-3 py-2 text-end font-medium">{t('fin.cash.cashToBank')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {shifts.map((s) => (
                      <tr
                        key={s.shiftId}
                        className={cn(
                          'hover:bg-muted/30',
                          selected.includes(s.shiftId) && 'bg-primary/5',
                        )}
                      >
                        <td className="px-3 py-2">
                          <Checkbox
                            checked={selected.includes(s.shiftId)}
                            onCheckedChange={() => toggle(s)}
                            aria-label={t('fin.cash.selectShift', { number: s.number })}
                          />
                        </td>
                        <td className="num px-3 py-2 font-medium">{s.number}</td>
                        <td className="px-3 py-2">{branchName(s.branchId)}</td>
                        <td className="px-3 py-2 text-muted-foreground">{s.cashierName}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                          {f.dateTime(s.closedAt)}
                        </td>
                        <td className="num px-3 py-2 text-end font-medium">{f.money(s.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <DepositDialog
        open={depositOpen}
        onOpenChange={setDepositOpen}
        shifts={chosen}
        bankAccounts={(data.data?.accounts ?? []).filter((a) => a.cashKind === 'bank')}
        onDone={() => setSelected([])}
      />
      <TransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        accounts={data.data?.accounts ?? []}
        defaultBranchId={branchId}
      />
    </>
  )
}

function AccountCard({
  account: a,
  branchName,
}: {
  account: CashAccountRow
  branchName: (id: string) => string
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const Icon = KIND_ICON[a.cashKind]
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" aria-hidden />
          </span>
          <div>
            <div className="text-sm font-medium leading-tight">{f.localized(a)}</div>
            <div className="num text-xs text-muted-foreground">{a.code}</div>
          </div>
        </div>
        <Badge variant="outline" className="font-normal">
          {t(`fin.cashKind.${a.cashKind}`)}
        </Badge>
      </div>
      <div className={cn('num text-2xl font-semibold', a.balance < 0 && 'text-destructive')}>
        {f.money(a.balance)}
      </div>
      {a.byBranch.length > 0 && (
        <ul className="space-y-1 border-t pt-2 text-sm">
          {a.byBranch.map((b) => (
            <li key={b.branchId} className="flex justify-between gap-2">
              <span className="text-muted-foreground">{branchName(b.branchId)}</span>
              <span className="num">{f.money(b.balance)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto text-xs text-muted-foreground">
        {a.lastMovement
          ? t('fin.cash.lastMovement', { date: f.date(a.lastMovement) })
          : t('fin.cash.noMovement')}
      </p>
    </Card>
  )
}

function DepositDialog({
  open,
  onOpenChange,
  shifts,
  bankAccounts,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  shifts: UndepositedShift[]
  bankAccounts: CashAccountRow[]
  onDone: () => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const deposit = useDeposit()
  const form = useForm<DepositFormValues>({ resolver: zodResolver(depositFormSchema) })
  const total = shifts.reduce((s, x) => s + x.amount, 0)

  useEffect(() => {
    if (!open) return
    form.reset({
      shiftIds: shifts.map((s) => s.shiftId),
      accountId: bankAccounts[0]?.accountId ?? '',
      date: todayIso(),
      reference: '',
    })
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = form.handleSubmit((values) =>
    deposit.mutate(values, {
      onSuccess: (r) => {
        toast.success(t('fin.cash.deposited', { number: r.number, amount: f.money(r.amount) }))
        onDone()
        onOpenChange(false)
      },
      onError: (e) => {
        if (!applyFieldErrors(e, form.setError)) onBoError(e)
      },
    }),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('fin.cash.depositTitle')}</DialogTitle>
              <DialogDescription>
                {t('fin.cash.depositDescription', { count: shifts.length, amount: f.money(total) })}
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="accountId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('fin.cash.bankAccount')}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t('fin.common.select')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {bankAccounts.map((a) => (
                        <SelectItem key={a.accountId} value={a.accountId}>
                          {f.localized(a)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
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
                name="reference"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.cash.slip')}</FormLabel>
                    <FormControl>
                      <Input maxLength={40} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="shiftIds"
              render={() => (
                <FormItem>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={deposit.isPending}>
                {t('fin.cash.confirmDeposit')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function TransferDialog({
  open,
  onOpenChange,
  accounts,
  defaultBranchId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accounts: CashAccountRow[]
  defaultBranchId: string | null
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const branches = useBranchOptions({ enabled: open })
  const transfer = useTransfer()
  const form = useForm<TransferFormValues>({ resolver: zodResolver(transferFormSchema) })

  useEffect(() => {
    if (!open) return
    form.reset({
      fromAccountId: accounts.find((a) => a.cashKind === 'bank')?.accountId ?? '',
      toAccountId: accounts.filter((a) => a.cashKind === 'bank')[1]?.accountId ?? '',
      branchId: defaultBranchId,
      amount: '' as unknown as number,
      date: todayIso(),
      memo: '',
    })
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const [from, to] = useWatch({ control: form.control, name: ['fromAccountId', 'toAccountId'] })
  const needsBranch = accounts.some(
    (a) => (a.accountId === from || a.accountId === to) && a.cashKind === 'cash',
  )

  const onSubmit = form.handleSubmit((values) =>
    transfer.mutate(transferFormSchema.parse(values), {
      onSuccess: (r) => {
        toast.success(t('fin.cash.transferred', { number: r.number }))
        onOpenChange(false)
      },
      onError: (e) => {
        if (!applyFieldErrors(e, form.setError)) onBoError(e)
      },
    }),
  )

  const accountSelect = (name: 'fromAccountId' | 'toAccountId', label: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder={t('fin.common.select')} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.accountId} value={a.accountId}>
                  <span className="num">{a.code}</span> {f.localized(a)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('fin.cash.transfer')}</DialogTitle>
              <DialogDescription>{t('fin.cash.transferDescription')}</DialogDescription>
            </DialogHeader>
            {accountSelect('fromAccountId', t('fin.cash.from'))}
            {accountSelect('toAccountId', t('fin.cash.to'))}
            {needsBranch && (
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
                        <SelectItem value={NONE}>{t('fin.common.select')}</SelectItem>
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
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.common.amount')}</FormLabel>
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
            </div>
            <FormField
              control={form.control}
              name="memo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('fin.journal.memo')}</FormLabel>
                  <FormControl>
                    <Input maxLength={120} {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={transfer.isPending}>
                {t('fin.cash.transfer')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
