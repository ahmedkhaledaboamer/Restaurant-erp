import { useNavigate } from '@tanstack/react-router'
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ListTree,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { RowActions } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { onBoError } from '@/features/inventory/api/bo-cache'
import { cn } from '@/lib/utils'
import { useAccounts, useDeleteAccount } from '../api/use-accounting'
import type { AccountRow } from '../schemas/accounting.schema'
import { AccountSheet } from './account-sheet'
import { AccountingTabs, todayIso, useActiveBranch } from './finance-ui'

/** Section 11 — editable chart of accounts with balances. */
export function ChartOfAccountsPage() {
  const { t } = useTranslation()
  const f = useBoFormat()
  const branchId = useActiveBranch()
  const [asOf, setAsOf] = useState(todayIso)
  const accounts = useAccounts({ asOf, branchId })
  const remove = useDeleteAccount()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string> | null>(null)
  const [sheet, setSheet] = useState<{
    open: boolean
    account: AccountRow | null
    parent: AccountRow | null
  }>({ open: false, account: null, parent: null })

  const rows = useMemo(() => accounts.data ?? [], [accounts.data])
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])
  const groups = useMemo(() => rows.filter((r) => r.isGroup).map((r) => r.id), [rows])
  // Collapsed by default below the second level
  const closed = useMemo(
    () => collapsed ?? new Set(rows.filter((r) => r.isGroup && r.depth >= 1).map((r) => r.id)),
    [collapsed, rows],
  )

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase()
    const matches = (r: AccountRow) =>
      !term ||
      r.code.includes(term) ||
      r.nameEn.toLowerCase().includes(term) ||
      r.nameAr.includes(term)
    const keep = new Set<string>()
    for (const r of rows) {
      if (!showInactive && !r.active) continue
      if (!matches(r)) continue
      keep.add(r.id)
      for (let p = r.parentId; p; p = byId.get(p)?.parentId ?? null) keep.add(p)
    }
    return rows.filter((r) => {
      if (!keep.has(r.id)) return false
      if (term) return true
      for (let p = r.parentId; p; p = byId.get(p)?.parentId ?? null) if (closed.has(p)) return false
      return true
    })
  }, [rows, byId, q, showInactive, closed])

  const toggle = (id: string) => {
    const next = new Set(closed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
  }

  const onDelete = async (a: AccountRow) => {
    const ok = await confirm({
      title: t('fin.accounts.deleteTitle', { name: `${a.code} ${f.localized(a)}` }),
      description: t('fin.accounts.deleteDescription'),
      confirmLabel: t('common.delete'),
      destructive: true,
    })
    if (ok)
      remove.mutate(a.id, {
        onSuccess: () => toast.success(t('fin.accounts.deleted')),
        onError: onBoError,
      })
  }

  return (
    <>
      <PageHeader
        title={t('nav.accounting')}
        description={t('fin.accounts.description')}
        breadcrumbs={[{ label: t('nav.accounting') }]}
        actions={
          <Can permission="accounting.create">
            <Button onClick={() => setSheet({ open: true, account: null, parent: null })}>
              <Plus />
              {t('fin.accounts.add')}
            </Button>
          </Can>
        }
      >
        <AccountingTabs active="accounts" />
      </PageHeader>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('fin.accounts.search')}
              aria-label={t('fin.accounts.search')}
              className="h-9 ps-8"
            />
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="coa-asof" className="text-sm text-muted-foreground">
              {t('fin.common.asOf')}
            </Label>
            <Input
              id="coa-asof"
              type="date"
              className="num h-9 w-40"
              value={asOf}
              onChange={(e) => e.target.value && setAsOf(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="coa-inactive" checked={showInactive} onCheckedChange={setShowInactive} />
            <Label htmlFor="coa-inactive" className="text-sm">
              {t('fin.accounts.showInactive')}
            </Label>
          </div>
          <div className="ms-auto flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setCollapsed(new Set())}>
              <ChevronsUpDown />
              {t('fin.common.expandAll')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setCollapsed(new Set(groups))}>
              <ChevronsDownUp />
              {t('fin.common.collapseAll')}
            </Button>
          </div>
        </div>

        {accounts.isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 10 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : accounts.isError ? (
          <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState icon={ListTree} title={t('fin.accounts.empty')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label={t('fin.tabs.accounts')}>
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="w-24 px-3 py-2 text-start font-medium">
                    {t('fin.accounts.code')}
                  </th>
                  <th className="px-3 py-2 text-start font-medium">{t('fin.accounts.name')}</th>
                  <th className="px-3 py-2 text-start font-medium">{t('fin.accounts.type')}</th>
                  <th className="px-3 py-2 text-end font-medium">{t('fin.common.balance')}</th>
                  <th className="w-12 px-3 py-2">
                    <span className="sr-only">{t('common.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((a) => (
                  <tr
                    key={a.id}
                    className={cn(
                      'hover:bg-muted/30',
                      a.isGroup && 'bg-muted/20 font-medium',
                      !a.active && 'text-muted-foreground',
                    )}
                  >
                    <td className="num px-3 py-2">{a.code}</td>
                    <td className="px-3 py-2">
                      <div
                        className="flex items-center gap-1"
                        style={{ paddingInlineStart: `${a.depth * 1.25}rem` }}
                      >
                        {a.isGroup ? (
                          <button
                            type="button"
                            onClick={() => toggle(a.id)}
                            aria-expanded={!closed.has(a.id)}
                            aria-label={t(
                              closed.has(a.id) ? 'fin.common.expand' : 'fin.common.collapse',
                              {
                                name: f.localized(a),
                              },
                            )}
                            className="rounded p-0.5 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            {closed.has(a.id) ? (
                              <ChevronRight className="size-4 rtl:rotate-180" />
                            ) : (
                              <ChevronDown className="size-4" />
                            )}
                          </button>
                        ) : (
                          <span className="inline-block w-5" aria-hidden />
                        )}
                        <span>{f.localized(a)}</span>
                        {a.system && (
                          <Lock
                            className="size-3 text-muted-foreground"
                            aria-label={t('fin.accounts.system')}
                          />
                        )}
                        {a.cashKind && (
                          <Badge variant="outline" className="ms-1 font-normal">
                            {t(`fin.cashKind.${a.cashKind}`)}
                          </Badge>
                        )}
                        {!a.active && (
                          <Badge variant="outline" className="ms-1 font-normal">
                            {t('common.inactive')}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                      {t(`fin.accountType.${a.type}`)}
                    </td>
                    <td
                      className={cn(
                        'num whitespace-nowrap px-3 py-2 text-end',
                        a.balance < 0 && 'text-destructive',
                      )}
                    >
                      {f.money(a.balance)}
                    </td>
                    <td className="px-2 py-1 text-end">
                      <RowActions
                        label={t('common.actions')}
                        actions={[
                          {
                            label: t('fin.accounts.viewLedger'),
                            icon: BookOpen,
                            hidden: a.isGroup && !a.used,
                            onSelect: () =>
                              void navigate({
                                to: '/accounting/statements',
                                search: { report: 'ledger', accountId: a.id },
                              }),
                          },
                          {
                            label: t('fin.accounts.addChild'),
                            icon: Plus,
                            permission: 'accounting.create',
                            hidden: !a.isGroup,
                            onSelect: () => setSheet({ open: true, account: null, parent: a }),
                          },
                          {
                            label: t('common.edit'),
                            icon: Pencil,
                            permission: 'accounting.edit',
                            onSelect: () => setSheet({ open: true, account: a, parent: null }),
                          },
                          {
                            label: t('common.delete'),
                            icon: Trash2,
                            permission: 'accounting.delete',
                            destructive: true,
                            separator: true,
                            disabled: a.system || a.used,
                            onSelect: () => void onDelete(a),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <AccountSheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        account={sheet.account}
        parent={sheet.parent}
        accounts={rows}
      />
    </>
  )
}
