import { Search, SearchX } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/shared/empty-state'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  MODULE_GROUPS,
  MODULES,
  type ModuleDef,
  type Permission,
  perm,
  STANDARD_ACTIONS,
  type StandardAction,
} from '@/lib/modules'
import { cn } from '@/lib/utils'

type Check = boolean | 'indeterminate'

const modulePermissions = (m: ModuleDef): Permission[] => [
  ...m.actions.map((a) => perm(m.key, a)),
  ...m.special.map((s) => perm(m.key, s)),
]

const triState = (granted: number, total: number): Check =>
  total === 0 ? false : granted === total ? true : granted > 0 ? 'indeterminate' : false

/**
 * Grant/revoke rules:
 *  - granting anything on a module also grants its View permission
 *  - revoking View revokes everything on that module (nothing works without it)
 */
function applyGrant(set: Set<Permission>, m: ModuleDef, permissions: Permission[]) {
  permissions.forEach((p) => set.add(p))
  if (m.actions.includes('view')) set.add(perm(m.key, 'view'))
}
function applyRevoke(set: Set<Permission>, m: ModuleDef, permissions: Permission[]) {
  if (permissions.includes(perm(m.key, 'view'))) modulePermissions(m).forEach((p) => set.delete(p))
  else permissions.forEach((p) => set.delete(p))
}

interface PermissionMatrixProps {
  value: Set<Permission>
  onChange: (next: Set<Permission>) => void
  readOnly?: boolean
}

export function PermissionMatrix({ value, onChange, readOnly = false }: PermissionMatrixProps) {
  const { t } = useTranslation()
  const [q, setQ] = useState('')

  const visibleModules = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return MODULES
    return MODULES.filter((m) =>
      [
        t(`nav.${m.key}`),
        t(`nav.groups.${m.group}`),
        m.key,
        ...m.special.map((s) => t(`permissions.special.${s}`)),
      ].some((label) => label.toLowerCase().includes(term)),
    )
  }, [q, t])

  const update = (fn: (draft: Set<Permission>) => void) => {
    if (readOnly) return
    const next = new Set(value)
    fn(next)
    onChange(next)
  }

  const toggle = (m: ModuleDef, permissions: Permission[], grant: boolean) =>
    update((draft) =>
      grant ? applyGrant(draft, m, permissions) : applyRevoke(draft, m, permissions),
    )

  const columnState = (action: StandardAction): Check => {
    const applicable = visibleModules.filter((m) => m.actions.includes(action))
    return triState(
      applicable.filter((m) => value.has(perm(m.key, action))).length,
      applicable.length,
    )
  }

  const toggleColumn = (action: StandardAction) => {
    const grant = columnState(action) !== true
    update((draft) => {
      for (const m of visibleModules) {
        if (!m.actions.includes(action)) continue
        if (grant) applyGrant(draft, m, [perm(m.key, action)])
        else applyRevoke(draft, m, [perm(m.key, action)])
      }
    })
  }

  const allVisible = visibleModules.flatMap(modulePermissions)
  const allState = triState(allVisible.filter((p) => value.has(p)).length, allVisible.length)

  const groups = MODULE_GROUPS.map((group) => ({
    group,
    modules: visibleModules.filter((m) => m.group === group),
  })).filter((g) => g.modules.length > 0)

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-card">
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQ('')}
          placeholder={t('roles.matrix.search')}
          aria-label={t('roles.matrix.search')}
          leading={<Search />}
          containerClassName="w-full sm:w-72"
          className="h-8"
        />
        {!readOnly && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <Checkbox
              checked={allState}
              onCheckedChange={() =>
                update((draft) => {
                  const grant = allState !== true
                  for (const m of visibleModules) {
                    if (grant) applyGrant(draft, m, modulePermissions(m))
                    else applyRevoke(draft, m, modulePermissions(m))
                  }
                })
              }
            />
            {q ? t('roles.matrix.selectAllVisible') : t('roles.matrix.selectAll')}
          </label>
        )}
      </div>

      {groups.length === 0 ? (
        <EmptyState
          compact
          icon={SearchX}
          title={t('table.noResultsTitle')}
          description={t('roles.matrix.noModules')}
        />
      ) : (
        <div className="max-h-[calc(100dvh-19rem)] min-h-[360px] overflow-auto">
          <table
            className="w-full min-w-[860px] border-separate border-spacing-0 text-sm"
            aria-label={t('roles.matrix.title')}
          >
            <thead className="sticky top-0 z-20 bg-card">
              <tr className="text-xs text-muted-foreground">
                <th
                  scope="col"
                  className="sticky start-0 z-10 w-60 border-b bg-card px-4 py-2.5 text-start font-medium"
                >
                  {t('roles.matrix.module')}
                </th>
                {STANDARD_ACTIONS.map((action) => (
                  <th key={action} scope="col" className="w-24 border-b px-2 py-2.5 font-medium">
                    <div className="flex flex-col items-center gap-1.5">
                      {t(`permissions.actions.${action}`)}
                      {!readOnly && (
                        <Checkbox
                          checked={columnState(action)}
                          onCheckedChange={() => toggleColumn(action)}
                          aria-label={t('roles.matrix.toggleColumn', {
                            action: t(`permissions.actions.${action}`),
                          })}
                        />
                      )}
                    </div>
                  </th>
                ))}
                <th scope="col" className="border-b px-4 py-2.5 text-start font-medium">
                  {t('roles.matrix.special')}
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map(({ group, modules }) => (
                <Fragment key={group}>
                  <tr>
                    <th
                      colSpan={STANDARD_ACTIONS.length + 2}
                      scope="colgroup"
                      className="border-b bg-muted/50 px-4 py-1.5 text-start text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                    >
                      {t(`nav.groups.${group}`)}
                    </th>
                  </tr>
                  {modules.map((m) => {
                    const all = modulePermissions(m)
                    const granted = all.filter((p) => value.has(p)).length
                    const name = t(`nav.${m.key}`)
                    return (
                      <tr key={m.key} className="group/row transition-colors hover:bg-muted/40">
                        <th
                          scope="row"
                          className="sticky start-0 z-10 border-b bg-card px-4 py-2.5 text-start font-normal group-hover/row:bg-muted/40"
                        >
                          <div className="flex items-center gap-3">
                            {!readOnly && (
                              <Checkbox
                                checked={triState(granted, all.length)}
                                onCheckedChange={() => toggle(m, all, granted !== all.length)}
                                aria-label={t('roles.matrix.toggleRow', { module: name })}
                              />
                            )}
                            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                              <m.icon className="size-4" aria-hidden />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-medium">{name}</span>
                              <span className="num block text-[11px] text-muted-foreground">
                                {granted}/{all.length}
                              </span>
                            </span>
                          </div>
                        </th>
                        {STANDARD_ACTIONS.map((action) => {
                          const p = perm(m.key, action)
                          if (!m.actions.includes(action)) {
                            return (
                              <td
                                key={action}
                                className="border-b px-2 text-center text-muted-foreground/40"
                                aria-label={t('roles.matrix.notApplicable')}
                              >
                                —
                              </td>
                            )
                          }
                          return (
                            <td key={action} className="border-b px-2 text-center">
                              <Checkbox
                                checked={value.has(p)}
                                disabled={readOnly}
                                onCheckedChange={(v) => toggle(m, [p], Boolean(v))}
                                aria-label={`${name} · ${t(`permissions.actions.${action}`)}`}
                                className="align-middle"
                              />
                            </td>
                          )
                        })}
                        <td className="border-b px-4 py-2">
                          {m.special.length === 0 ? (
                            <span className="text-muted-foreground/40">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {m.special.map((s) => {
                                const p = perm(m.key, s)
                                const on = value.has(p)
                                return (
                                  <button
                                    key={s}
                                    type="button"
                                    aria-pressed={on}
                                    disabled={readOnly}
                                    onClick={() => toggle(m, [p], !on)}
                                    className={cn(
                                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default',
                                      on
                                        ? 'border-primary/30 bg-primary/10 text-primary'
                                        : 'border-border text-muted-foreground hover:border-foreground/20 hover:text-foreground',
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'size-1.5 rounded-full',
                                        on ? 'bg-primary' : 'bg-muted-foreground/40',
                                      )}
                                      aria-hidden
                                    />
                                    {t(`permissions.special.${s}`)}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
