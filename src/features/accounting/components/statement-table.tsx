import { ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { cn } from '@/lib/utils'
import type { StatementRow } from '../schemas/accounting.schema'

export interface FlatRow {
  row: StatementRow
  depth: number
}

/** Rows of a statement section, depth-first (for print and CSV). */
export function flattenRows(root: StatementRow, depth = 0, out: FlatRow[] = []): FlatRow[] {
  out.push({ row: root, depth })
  for (const child of root.children) flattenRows(child, depth + 1, out)
  return out
}

/** % change against the comparison; none when the base is under AED 1 (it would be meaningless). */
export const changePct = (amount: number, compare: number | null) =>
  compare === null || Math.abs(compare) < 1 ? null : ((amount - compare) / Math.abs(compare)) * 100

/** One statement section with expandable groups; totals rows go between sections. */
export function StatementSection({
  root,
  hasCompare,
  defaultOpenDepth = 1,
}: {
  root: StatementRow
  hasCompare: boolean
  defaultOpenDepth?: number
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const [toggled, setToggled] = useState<Set<string>>(new Set())
  const isOpen = (row: StatementRow, depth: number) =>
    depth < defaultOpenDepth !== toggled.has(row.key)
  const flip = (key: string) =>
    setToggled((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const render = (row: StatementRow, depth: number): ReactNode => {
    const open = isOpen(row, depth)
    const expandable = row.children.length > 0
    const change = changePct(row.amount, row.compare)
    return (
      <Fragment key={row.key}>
        <tr
          className={cn(
            'hover:bg-muted/30',
            depth === 0 && 'bg-muted/40 font-semibold',
            depth > 0 && row.isGroup && 'font-medium',
          )}
        >
          <td className="px-3 py-1.5">
            <div
              className="flex items-center gap-1"
              style={{ paddingInlineStart: `${depth * 1.1}rem` }}
            >
              {expandable ? (
                <button
                  type="button"
                  onClick={() => flip(row.key)}
                  aria-expanded={open}
                  aria-label={t(open ? 'fin.common.collapse' : 'fin.common.expand', {
                    name: f.pick(row.nameEn, row.nameAr),
                  })}
                  className="rounded p-0.5 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {open ? (
                    <ChevronDown className="size-4" />
                  ) : (
                    <ChevronRight className="size-4 rtl:rotate-180" />
                  )}
                </button>
              ) : (
                <span className="inline-block w-5" aria-hidden />
              )}
              {row.code && (
                <span className="num me-1 text-xs text-muted-foreground">{row.code}</span>
              )}
              <span>{f.pick(row.nameEn, row.nameAr)}</span>
            </div>
          </td>
          <td
            className={cn(
              'num whitespace-nowrap px-3 py-1.5 text-end',
              row.amount < 0 && 'text-destructive',
            )}
          >
            {f.money(row.amount)}
          </td>
          {hasCompare && (
            <>
              <td className="num whitespace-nowrap px-3 py-1.5 text-end text-muted-foreground">
                {row.compare === null ? '—' : f.money(row.compare)}
              </td>
              <td className="num whitespace-nowrap px-3 py-1.5 text-end text-muted-foreground">
                {change === null ? (
                  '—'
                ) : (
                  <span dir="ltr">{`${change > 0 ? '+' : ''}${f.pct(change)}`}</span>
                )}
              </td>
            </>
          )}
        </tr>
        {open && row.children.map((c) => render(c, depth + 1))}
      </Fragment>
    )
  }

  return <>{render(root, 0)}</>
}

/** Highlighted total line (gross profit, net profit, totals). */
export function TotalRow({
  label,
  amount,
  compare,
  hasCompare,
  strong,
}: {
  label: string
  amount: number
  compare: number | null
  hasCompare: boolean
  strong?: boolean
}) {
  const f = useBoFormat()
  const change = changePct(amount, compare)
  return (
    <tr
      className={cn(
        'border-y-2 border-border',
        strong ? 'bg-primary/5 text-base font-bold' : 'font-semibold',
      )}
    >
      <td className="px-3 py-2">{label}</td>
      <td
        className={cn('num whitespace-nowrap px-3 py-2 text-end', amount < 0 && 'text-destructive')}
      >
        {f.money(amount)}
      </td>
      {hasCompare && (
        <>
          <td className="num whitespace-nowrap px-3 py-2 text-end text-muted-foreground">
            {compare === null ? '—' : f.money(compare)}
          </td>
          <td className="num whitespace-nowrap px-3 py-2 text-end text-muted-foreground">
            {change === null ? (
              '—'
            ) : (
              <span dir="ltr">{`${change > 0 ? '+' : ''}${f.pct(change)}`}</span>
            )}
          </td>
        </>
      )}
    </tr>
  )
}

export function StatementHead({
  hasCompare,
  currentLabel,
  compareLabel,
}: {
  hasCompare: boolean
  currentLabel: string
  compareLabel?: string
}) {
  const { t } = useTranslation()
  return (
    <thead className="text-xs text-muted-foreground">
      <tr className="border-b">
        <th className="px-3 py-2 text-start font-medium">{t('fin.accounts.name')}</th>
        <th className="px-3 py-2 text-end font-medium">{currentLabel}</th>
        {hasCompare && (
          <>
            <th className="px-3 py-2 text-end font-medium">{compareLabel}</th>
            <th className="px-3 py-2 text-end font-medium">{t('fin.statements.change')}</th>
          </>
        )}
      </tr>
    </thead>
  )
}
