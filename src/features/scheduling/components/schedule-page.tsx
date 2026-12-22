import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { getRouteApi } from '@tanstack/react-router'
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  Printer,
  Save,
  Share2,
} from 'lucide-react'
import { Fragment, type ReactNode, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  useCopyPreviousWeek,
  useSaveSchedule,
  useScheduleWeek,
} from '@/features/attendance/api/use-attendance'
import {
  BlockSkeleton,
  BranchSelect,
  todayDubai,
} from '@/features/employees/components/people-shared'
import { printService } from '@/features/receipts/lib/print-service'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { addDays, segmentMinutes, weekStartOf } from '../lib/dates'
import { scheduleWarnings, weeklyHours } from '../lib/warnings'
import type { ScheduleShift, ScheduleWeek, ShiftTemplate } from '../schemas/schedule.schema'

const routeApi = getRouteApi('/_app/scheduling')

const COLOR: Record<ShiftTemplate['color'], string> = {
  violet: 'border-primary/30 bg-primary/10 text-primary',
  amber: 'border-warning/30 bg-warning/10 text-warning',
  sky: 'border-info/30 bg-info/10 text-info',
  emerald: 'border-success/30 bg-success/10 text-success',
}

const segLabel = (s: ScheduleShift) => s.segments.map((x) => `${x.start}–${x.end}`).join(' · ')

function TemplateChip({ template, label }: { template: ShiftTemplate; label: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `tpl:${template.id}`,
  })
  return (
    <button
      type="button"
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={cn(
        'cursor-grab touch-none rounded-md border px-2.5 py-1 text-xs font-medium',
        COLOR[template.color],
        isDragging && 'z-10 opacity-80 shadow-lg',
      )}
      {...listeners}
      {...attributes}
    >
      {label}
      <span className="num ms-1 font-normal" dir="ltr">
        {template.segments.map((s) => `${s.start}–${s.end}`).join(', ')}
      </span>
    </button>
  )
}

function ShiftChip({
  shift,
  template,
  editable,
}: {
  shift: ScheduleShift
  template: ShiftTemplate | undefined
  editable: boolean
}) {
  // No role/tabindex from dnd-kit here: the chip sits inside the cell's button (no nested
  // interactive controls). Pointer users drag it; keyboard users edit through the cell.
  const { listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `shift:${shift.id}`,
    disabled: !editable,
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={cn(
        'num touch-none rounded border px-1.5 py-1 text-[11px] font-medium leading-tight',
        COLOR[template?.color ?? 'violet'],
        editable && 'cursor-grab',
        isDragging && 'relative z-20 opacity-80 shadow-lg',
      )}
      dir="ltr"
      {...listeners}
    >
      {segLabel(shift)}
    </div>
  )
}

function Cell({
  id,
  children,
  highlight,
}: {
  id: string
  children: ReactNode
  highlight?: 'leave' | 'warning' | null
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <td
      ref={setNodeRef}
      className={cn(
        'h-14 min-w-28 border-s p-1 align-top',
        highlight === 'leave' && 'bg-info/5',
        highlight === 'warning' && 'bg-destructive/5',
        isOver && 'bg-primary/10 ring-2 ring-inset ring-primary/40',
      )}
    >
      {children}
    </td>
  )
}

export function SchedulePage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const can = usePermissions()
  const confirm = useConfirm()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const week = weekStartOf(typeof search.week === 'string' ? search.week : todayDubai())
  const branchId = typeof search.branch === 'string' ? search.branch : null
  const query = useScheduleWeek(week, branchId)
  const save = useSaveSchedule()
  const copy = useCopyPreviousWeek()
  const editable = can('attendance.edit')
  const [shifts, setShifts] = useState<ScheduleShift[]>([])
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (query.data && !query.isPlaceholderData) {
      setShifts(query.data.shifts)
      setDirty(false)
    }
  }, [query.data, query.isPlaceholderData])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  )

  const data: ScheduleWeek | undefined = query.data
  const templates = useMemo(() => new Map((data?.templates ?? []).map((x) => [x.id, x])), [data])
  const employees = data?.employees ?? []
  const byCell = useMemo(() => {
    const map = new Map<string, ScheduleShift[]>()
    for (const s of shifts)
      map.set(`${s.employeeId}:${s.date}`, [...(map.get(`${s.employeeId}:${s.date}`) ?? []), s])
    return map
  }, [shifts])
  const leaveCells = useMemo(
    () => new Map((data?.leaves ?? []).map((l) => [`${l.employeeId}:${l.date}`, l])),
    [data],
  )
  const warnings = useMemo(
    () => scheduleWarnings(shifts, data?.leaves ?? [], data?.maxWeeklyHours ?? 48),
    [shifts, data],
  )
  const warnCells = new Set(warnings.filter((w) => w.date).map((w) => `${w.employeeId}:${w.date}`))
  const hours = weeklyHours(shifts)
  const nameOf = (id: string) => employees.find((e) => e.id === id)?.name ?? id

  const dayTotals = (data?.days ?? []).map((date) => {
    let minutes = 0
    let cost = 0
    for (const s of shifts) {
      if (s.date !== date) continue
      const m = segmentMinutes(s.segments)
      minutes += m
      cost += (m / 60) * (employees.find((e) => e.id === s.employeeId)?.hourlyCost ?? 0)
    }
    const forecast = data?.forecast[date] ?? 0
    return {
      date,
      hours: minutes / 60,
      cost,
      forecast,
      percent: forecast ? (cost / forecast) * 100 : 0,
    }
  })
  const weekCost = dayTotals.reduce((s, d) => s + d.cost, 0)
  const weekForecast = dayTotals.reduce((s, d) => s + d.forecast, 0)

  const setWeek = (next: string) =>
    void navigate({ search: (prev) => ({ ...prev, week: next }), replace: true })

  const guardDirty = async (action: () => void) => {
    if (dirty) {
      const ok = await confirm({
        title: t('common.discardTitle'),
        description: t('hr.schedule.unsaved'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      if (!ok) return
    }
    action()
  }

  const assign = (employeeId: string, date: string, template: ShiftTemplate | null) => {
    const employee = employees.find((e) => e.id === employeeId)
    if (!employee) return
    setShifts((prev) => {
      const rest = prev.filter((s) => !(s.employeeId === employeeId && s.date === date))
      return template
        ? [
            ...rest,
            {
              id: `new_${employeeId}_${date}_${template.id}`,
              employeeId,
              date,
              templateId: template.id,
              segments: template.segments,
              branchId: employee.branchId,
              note: '',
            },
          ]
        : rest
    })
    setDirty(true)
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || !editable) return
    const [, employeeId, date] = String(over.id).split(':') as [string, string, string]
    const id = String(active.id)
    if (id.startsWith('tpl:')) {
      const template = templates.get(id.slice(4))
      if (template) assign(employeeId, date, template)
      return
    }
    const shiftId = id.slice(6)
    setShifts((prev) =>
      prev.map((s) =>
        s.id === shiftId
          ? {
              ...s,
              employeeId,
              date,
              branchId: employees.find((e) => e.id === employeeId)?.branchId ?? s.branchId,
            }
          : s,
      ),
    )
    setDirty(true)
  }

  const shareText = () =>
    [
      `${t('nav.scheduling')} · ${locale.date(week)} → ${locale.date(addDays(week, 6))}`,
      ...employees.map((e) => {
        const days = (data?.days ?? []).map((d) => {
          const s = byCell.get(`${e.id}:${d}`)
          return `${locale.weekday(`${d}T12:00:00+04:00`)}: ${s?.length ? s.map(segLabel).join(', ') : t('hr.schedule.off')}`
        })
        return `\n${e.name}\n${days.join('\n')}`
      }),
    ].join('\n')

  const print = () =>
    void printService.print({
      paper: 'a4',
      content: (
        <div style={{ fontFamily: 'system-ui, sans-serif', fontSize: 11 }} dir={locale.dir}>
          <h1 style={{ fontSize: 16, marginBottom: 8 }}>
            {t('nav.scheduling')} · {locale.date(week)} → {locale.date(addDays(week, 6))}
          </h1>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'start', borderBottom: '1px solid #999', padding: 4 }}>
                  {t('hr.common.employee')}
                </th>
                {(data?.days ?? []).map((d) => (
                  <th key={d} style={{ borderBottom: '1px solid #999', padding: 4 }}>
                    {locale.weekday(`${d}T12:00:00+04:00`)} {d.slice(8)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id}>
                  <td style={{ borderBottom: '1px solid #ddd', padding: 4 }}>{e.name}</td>
                  {(data?.days ?? []).map((d) => (
                    <td
                      key={d}
                      style={{ borderBottom: '1px solid #ddd', padding: 4, textAlign: 'center' }}
                      dir="ltr"
                    >
                      {byCell.get(`${e.id}:${d}`)?.map(segLabel).join(' / ') ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    })

  const departments = [...new Set(employees.map((e) => e.department))]

  return (
    <>
      <PageHeader
        title={t('nav.scheduling')}
        description={t('hr.schedule.description')}
        breadcrumbs={[{ label: t('nav.groups.people') }, { label: t('nav.scheduling') }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={print} disabled={!data}>
              <Printer />
              {t('hr.common.print')}
            </Button>
            <Button
              variant="outline"
              disabled={!data}
              onClick={() =>
                window.open(
                  `https://wa.me/?text=${encodeURIComponent(shareText())}`,
                  '_blank',
                  'noopener',
                )
              }
            >
              <Share2 />
              {t('hr.schedule.share')}
            </Button>
            <Can permission="attendance.edit">
              <Button
                variant="outline"
                loading={copy.isPending}
                onClick={() => void guardDirty(() => copy.mutate({ weekStart: week, branchId }))}
              >
                <Copy />
                {t('hr.schedule.copyLastWeek')}
              </Button>
              <Button
                disabled={!dirty}
                loading={save.isPending}
                onClick={() =>
                  save.mutate(
                    { weekStart: week, branchId, shifts },
                    { onSuccess: () => setDirty(false) },
                  )
                }
              >
                <Save />
                {t('common.save')}
              </Button>
            </Can>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label={t('hr.schedule.previousWeek')}
            onClick={() => void guardDirty(() => setWeek(addDays(week, -7)))}
          >
            <ChevronLeft className="rtl:-scale-x-100" />
          </Button>
          <span className="num text-center text-sm font-medium sm:min-w-52">
            {locale.date(week)} → {locale.date(addDays(week, 6))}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('hr.schedule.nextWeek')}
            onClick={() => void guardDirty(() => setWeek(addDays(week, 7)))}
          >
            <ChevronRight className="rtl:-scale-x-100" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void guardDirty(() => setWeek(weekStartOf(todayDubai())))}
          >
            {t('hr.schedule.thisWeek')}
          </Button>
        </div>
        <BranchSelect
          value={branchId}
          onChange={(b) =>
            void guardDirty(() =>
              navigate({ search: (prev) => ({ ...prev, branch: b ?? undefined }), replace: true }),
            )
          }
        />
        {dirty && <Badge variant="warning">{t('hr.schedule.unsavedBadge')}</Badge>}
        {data?.edited && !dirty && <Badge variant="muted">{t('hr.schedule.customised')}</Badge>}
      </div>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !data ? (
        <BlockSkeleton rows={8} />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={t('hr.schedule.emptyTitle')}
          description={t('hr.schedule.emptyDescription')}
        />
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          {editable && (
            <Card className="mb-4">
              <CardContent className="flex flex-wrap items-center gap-2 p-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {t('hr.schedule.templatesHint')}
                </span>
                {data.templates.map((tpl) => (
                  <TemplateChip key={tpl.id} template={tpl} label={locale.localized(tpl)} />
                ))}
              </CardContent>
            </Card>
          )}

          {warnings.length > 0 && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
            >
              <p className="mb-1 flex items-center gap-2 font-medium text-destructive">
                <AlertTriangle className="size-4" aria-hidden />
                {t('hr.schedule.warningsTitle', { count: warnings.length })}
              </p>
              <ul className="list-disc space-y-0.5 ps-6 text-muted-foreground">
                {warnings.slice(0, 8).map((w) => (
                  <li key={`${w.kind}-${w.employeeId}-${w.date}`}>
                    {t(`hr.schedule.warnings.${w.kind}`, {
                      name: nameOf(w.employeeId),
                      date: w.date ? locale.date(w.date) : '',
                      hours: w.hours,
                      max: data.maxWeeklyHours,
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-muted/50 text-xs">
                <tr>
                  <th className="sticky start-0 z-10 min-w-48 bg-muted/50 p-2 text-start">
                    {t('hr.common.employee')}
                  </th>
                  {data.days.map((d) => (
                    <th
                      key={d}
                      className={cn(
                        'border-s p-2 text-center',
                        d === todayDubai() && 'text-primary',
                      )}
                    >
                      <div>{locale.weekday(`${d}T12:00:00+04:00`)}</div>
                      <div className="num font-normal text-muted-foreground">{locale.date(d)}</div>
                    </th>
                  ))}
                  <th className="border-s p-2 text-end">{t('hr.schedule.hours')}</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((dep) => (
                  <Fragment key={dep}>
                    <tr key={`dep-${dep}`} className="bg-muted/30">
                      <td
                        colSpan={9}
                        className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                      >
                        {t(`hr.departments.${dep}`)}
                      </td>
                    </tr>
                    {employees
                      .filter((e) => e.department === dep)
                      .map((e) => {
                        const h = hours.get(e.id) ?? 0
                        return (
                          <tr key={e.id} className="border-t">
                            <td className="sticky start-0 z-10 bg-card p-2">
                              <div className="font-medium">{e.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {t(`hr.jobTitles.${e.jobTitle}`)}
                              </div>
                            </td>
                            {data.days.map((d) => {
                              const key = `${e.id}:${d}`
                              const cellShifts = byCell.get(key) ?? []
                              const leave = leaveCells.get(key)
                              return (
                                <Cell
                                  key={d}
                                  id={`cell:${e.id}:${d}`}
                                  highlight={
                                    warnCells.has(key) ? 'warning' : leave ? 'leave' : null
                                  }
                                >
                                  <Popover>
                                    <PopoverTrigger asChild disabled={!editable}>
                                      <div
                                        role={editable ? 'button' : undefined}
                                        tabIndex={editable ? 0 : undefined}
                                        className="flex h-full min-h-12 flex-col gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      >
                                        {/* Named by its content (shifts, leave or "Off") after who and when */}
                                        <span className="sr-only">{`${e.name} · ${locale.date(d)}`}</span>
                                        {leave && (
                                          <span className="rounded bg-info/10 px-1 text-[10px] font-medium text-info">
                                            {t(`hr.leaves.types.${leave.type}`)}
                                            {leave.status === 'pending'
                                              ? ` · ${t('hr.leaves.status.pending')}`
                                              : ''}
                                          </span>
                                        )}
                                        {cellShifts.map((s) => (
                                          <ShiftChip
                                            key={s.id}
                                            shift={s}
                                            template={
                                              s.templateId ? templates.get(s.templateId) : undefined
                                            }
                                            editable={editable}
                                          />
                                        ))}
                                        {!cellShifts.length && !leave && (
                                          <span className="m-auto text-[11px] text-muted-foreground">
                                            {t('hr.schedule.off')}
                                          </span>
                                        )}
                                      </div>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-56 p-1">
                                      {data.templates.map((tpl) => (
                                        <button
                                          key={tpl.id}
                                          type="button"
                                          className="flex w-full items-center justify-between rounded px-2 py-1.5 text-sm hover:bg-accent"
                                          onClick={() => assign(e.id, d, tpl)}
                                        >
                                          {locale.localized(tpl)}
                                          <span
                                            className="num text-xs text-muted-foreground"
                                            dir="ltr"
                                          >
                                            {tpl.segments
                                              .map((s) => `${s.start}–${s.end}`)
                                              .join(', ')}
                                          </span>
                                        </button>
                                      ))}
                                      <button
                                        type="button"
                                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm text-destructive hover:bg-destructive/10"
                                        onClick={() => assign(e.id, d, null)}
                                      >
                                        <Eraser className="size-4" aria-hidden />
                                        {t('hr.schedule.setOff')}
                                      </button>
                                    </PopoverContent>
                                  </Popover>
                                </Cell>
                              )
                            })}
                            <td
                              className={cn(
                                'num border-s p-2 text-end',
                                h > data.maxWeeklyHours && 'font-semibold text-destructive',
                              )}
                            >
                              {locale.number(h, { maximumFractionDigits: 1 })}
                            </td>
                          </tr>
                        )
                      })}
                  </Fragment>
                ))}
              </tbody>
              <tfoot className="border-t-2 bg-muted/30 text-xs">
                <tr>
                  <th className="sticky start-0 bg-muted/30 p-2 text-start">
                    {t('hr.schedule.labourCost')}
                  </th>
                  {dayTotals.map((d) => (
                    <td key={d.date} className="num border-s p-2 text-center">
                      {locale.currency(Math.round(d.cost))}
                    </td>
                  ))}
                  <td className="num border-s p-2 text-end font-semibold">
                    {locale.currency(Math.round(weekCost))}
                  </td>
                </tr>
                <tr>
                  <th className="sticky start-0 bg-muted/30 p-2 text-start">
                    {t('hr.schedule.forecastSales')}
                  </th>
                  {dayTotals.map((d) => (
                    <td key={d.date} className="num border-s p-2 text-center text-muted-foreground">
                      {locale.currencyCompact(d.forecast)}
                    </td>
                  ))}
                  <td className="num border-s p-2 text-end">
                    {locale.currencyCompact(weekForecast)}
                  </td>
                </tr>
                <tr>
                  <th className="sticky start-0 bg-muted/30 p-2 text-start">
                    {t('hr.schedule.labourPercent')}
                  </th>
                  {dayTotals.map((d) => (
                    <td
                      key={d.date}
                      className={cn(
                        'num border-s p-2 text-center font-medium',
                        d.percent > 30 ? 'text-destructive' : 'text-success',
                      )}
                    >
                      {locale.percent(d.percent)}
                    </td>
                  ))}
                  <td className="num border-s p-2 text-end font-semibold">
                    {locale.percent(weekForecast ? (weekCost / weekForecast) * 100 : 0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t('hr.schedule.costNote')}</p>
        </DndContext>
      )}
    </>
  )
}
