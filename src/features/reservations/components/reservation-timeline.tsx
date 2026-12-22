import { CalendarX2 } from 'lucide-react'
import {
  Fragment,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { dayKey, fromMinutesOfDay, toMinutesOfDay } from '@/features/scheduling/lib/dates'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import { useReservationTimeline, useUpdateReservation } from '../api/use-reservations'
import type { Reservation, ReservationStatus } from '../schemas/reservation.schema'
import type { ReservationDraft } from './reservation-form-drawer'

const SLOT_W = 22
const ROW_H = 44
const LABEL_W = 104

export const STATUS_BLOCK: Record<ReservationStatus, string> = {
  pending: 'border-warning bg-warning/15',
  confirmed: 'border-info bg-info/15',
  seated: 'border-primary bg-primary/15',
  completed: 'border-success bg-success/10 opacity-70',
  noShow: 'border-destructive bg-destructive/10 opacity-60',
  cancelled: 'border-muted-foreground bg-muted opacity-50',
}

interface DragState {
  id: string
  mode: 'move' | 'resize'
  startX: number
  startY: number
  fromTable: string
  deltaMin: number
  tableId: string
  moved: boolean
}

export function ReservationTimeline({
  date,
  branchId,
  showCancelled,
  onOpen,
  onCreate,
}: {
  date: string
  branchId: string | null
  showCancelled: boolean
  onOpen: (r: Reservation) => void
  onCreate: (draft: Partial<ReservationDraft>) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const can = usePermissions()
  const timeline = useReservationTimeline(date, branchId)
  const update = useUpdateReservation()
  const [drag, setDrag] = useState<DragState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const [nowMin, setNowMin] = useState(() =>
    toMinutesOfDay(new Date(Date.now() + 4 * 3_600_000).toISOString().slice(11, 16)),
  )
  useEffect(() => {
    const id = window.setInterval(
      () =>
        setNowMin(toMinutesOfDay(new Date(Date.now() + 4 * 3_600_000).toISOString().slice(11, 16))),
      60_000,
    )
    return () => window.clearInterval(id)
  }, [])

  const data = timeline.data
  const open = data ? toMinutesOfDay(data.open) : 660
  const close = data ? (data.close === '24:00' ? 1440 : toMinutesOfDay(data.close)) : 1440
  const slots = (close - open) / 15
  const width = slots * SLOT_W
  const dir = locale.isRtl ? -1 : 1
  const canEdit = can('reservations.edit')

  const areas = useMemo(() => {
    const map = new Map<
      string,
      { id: string; nameEn: string; nameAr: string; tables: NonNullable<typeof data>['tables'] }
    >()
    for (const table of data?.tables ?? []) {
      const area = map.get(table.areaId) ?? {
        id: table.areaId,
        nameEn: table.areaNameEn,
        nameAr: table.areaNameAr,
        tables: [],
      }
      area.tables.push(table)
      map.set(table.areaId, area)
    }
    return [...map.values()]
  }, [data])

  const visible = (data?.reservations ?? []).filter(
    (r) => showCancelled || r.status !== 'cancelled',
  )
  const byTable = useMemo(() => {
    const map = new Map<string, Reservation[]>()
    for (const r of visible) for (const id of r.tableIds) map.set(id, [...(map.get(id) ?? []), r])
    return map
  }, [visible])
  const unassigned = visible.filter((r) => r.tableIds.length === 0)

  if (timeline.isError)
    return <ErrorState error={timeline.error} onRetry={() => void timeline.refetch()} />
  if (!data)
    return (
      <Card className="space-y-2 p-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </Card>
    )
  if (!data.tables.length)
    return (
      <EmptyState
        icon={CalendarX2}
        title={t('crm.reservations.noFloorTitle')}
        description={t('crm.reservations.noFloorDescription')}
      />
    )

  const onPointerDown = (
    e: ReactPointerEvent,
    r: Reservation,
    tableId: string,
    mode: DragState['mode'],
  ) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const state: DragState = {
      id: r.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      fromTable: tableId,
      tableId,
      deltaMin: 0,
      moved: false,
    }
    dragRef.current = state
    setDrag(state)
    const movable = canEdit && ['pending', 'confirmed', 'seated'].includes(r.status)
    const move = (ev: PointerEvent) => {
      const cur = dragRef.current
      if (!cur) return
      const dx = (ev.clientX - cur.startX) * dir
      const moved =
        cur.moved || Math.abs(ev.clientX - cur.startX) > 4 || Math.abs(ev.clientY - cur.startY) > 4
      if (!movable) {
        dragRef.current = { ...cur, moved }
        return
      }
      let tableIdNext = cur.tableId
      if (cur.mode === 'move') {
        const row = document
          .elementsFromPoint(ev.clientX, ev.clientY)
          .map((el) => (el as HTMLElement).closest<HTMLElement>('[data-table-row]'))
          .find(Boolean)
        if (row?.dataset.tableRow) tableIdNext = row.dataset.tableRow
      }
      const next = { ...cur, moved, deltaMin: Math.round(dx / SLOT_W) * 15, tableId: tableIdNext }
      dragRef.current = next
      setDrag(next)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      const cur = dragRef.current
      dragRef.current = null
      setDrag(null)
      if (!cur) return
      if (!cur.moved) return onOpen(r)
      if (!movable || (cur.deltaMin === 0 && cur.tableId === cur.fromTable)) return
      const start = toMinutesOfDay(r.time)
      if (cur.mode === 'resize') {
        const duration = Math.max(30, r.durationMinutes + cur.deltaMin)
        if (duration !== r.durationMinutes)
          update.mutate({ id: r.id, payload: { durationMinutes: duration } })
        return
      }
      const nextStart = Math.min(Math.max(open, start + cur.deltaMin), close - 30)
      const tableIds =
        cur.tableId === cur.fromTable
          ? r.tableIds
          : [...new Set(r.tableIds.map((id) => (id === cur.fromTable ? cur.tableId : id)))]
      update.mutate({ id: r.id, payload: { time: fromMinutesOfDay(nextStart), tableIds } })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const blockFor = (r: Reservation, tableId: string) => {
    const active = drag?.id === r.id && drag.moved
    let start = toMinutesOfDay(r.time)
    let duration = r.durationMinutes
    if (active && drag.mode === 'move') start += drag.deltaMin
    if (active && drag.mode === 'resize') duration = Math.max(30, duration + drag.deltaMin)
    const left = ((start - open) / 15) * SLOT_W
    const w = Math.max(SLOT_W * 2, (duration / 15) * SLOT_W)
    const ghost =
      active && drag.mode === 'move' && drag.tableId !== tableId && drag.fromTable === tableId
    const draggable = canEdit && ['pending', 'confirmed', 'seated'].includes(r.status)
    return (
      <div
        key={`${r.id}:${tableId}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpen(r)
          }
        }}
        onPointerDown={(e) => onPointerDown(e, r, tableId, 'move')}
        className={cn(
          'absolute bottom-1 top-1 flex select-none flex-col justify-center overflow-hidden rounded-md border-s-4 px-2 text-xs shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
          STATUS_BLOCK[r.status],
          draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
          active && 'z-20 shadow-lg ring-2 ring-primary',
          ghost && 'opacity-30',
        )}
        style={{ insetInlineStart: left, width: w, touchAction: 'none' }}
      >
        <span className="sr-only">
          {t('crm.reservations.blockLabel', {
            name: r.name,
            time: r.time,
            guests: r.partySize,
            status: t(`crm.reservations.status.${r.status}`),
          })}
        </span>
        <span aria-hidden className="truncate font-medium">
          {r.name}
        </span>
        <span aria-hidden className="num truncate text-[11px] text-muted-foreground">
          {fromMinutesOfDay(start)} · {t('crm.reservations.guestsShort', { count: r.partySize })}
          {r.occasion !== 'none' && ` · ${t(`crm.reservations.occasions.${r.occasion}`)}`}
        </span>
        {draggable && (
          <span
            aria-hidden
            onPointerDown={(e) => onPointerDown(e, r, tableId, 'resize')}
            className="absolute inset-y-0 end-0 w-2 cursor-ew-resize hover:bg-foreground/10"
          />
        )}
      </div>
    )
  }

  const onRowClick = (e: React.MouseEvent<HTMLDivElement>, tableId: string) => {
    if (!can('reservations.create') || e.target !== e.currentTarget) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = locale.isRtl ? rect.right - e.clientX : e.clientX - rect.left
    const minute = open + Math.floor(x / SLOT_W) * 15
    onCreate({ tableIds: [tableId], time: fromMinutesOfDay(Math.min(minute, close - 60)) })
  }

  const isToday = date === dayKey()
  const hours = Array.from({ length: Math.ceil((close - open) / 60) }, (_, i) => open + i * 60)

  return (
    <Card className="overflow-hidden">
      <div
        className="overflow-x-auto"
        role="region"
        aria-label={t('crm.reservations.tabs.timeline')}
        tabIndex={0}
      >
        <div className="relative" style={{ width: width + LABEL_W }}>
          <div className="sticky top-0 z-30 flex border-b bg-card text-[11px] text-muted-foreground">
            <div
              className="sticky start-0 z-10 shrink-0 border-e bg-card"
              style={{ width: LABEL_W }}
            />
            <div className="relative h-8" style={{ width }}>
              {hours.map((h) => (
                <span
                  key={h}
                  className="num absolute top-2 border-s ps-1"
                  style={{ insetInlineStart: ((h - open) / 15) * SLOT_W }}
                >
                  {fromMinutesOfDay(h)}
                </span>
              ))}
            </div>
          </div>
          {areas.map((area) => (
            <Fragment key={area.id}>
              <div className="flex border-b bg-muted/40 text-xs font-semibold">
                <div className="sticky start-0 bg-muted/40 px-3 py-1.5" style={{ width: LABEL_W }}>
                  {locale.pick(area.nameEn, area.nameAr)}
                </div>
              </div>
              {area.tables.map((table) => (
                <div
                  key={table.id}
                  className="flex border-b last:border-0"
                  style={{ height: ROW_H }}
                >
                  <div
                    className="sticky start-0 z-10 flex shrink-0 flex-col justify-center border-e bg-card px-3"
                    style={{ width: LABEL_W }}
                  >
                    <span className="num text-sm font-medium">
                      {t('crm.reservations.table', { number: table.number })}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {t('crm.reservations.seats', { count: table.seats })}
                    </span>
                  </div>
                  <div
                    data-table-row={table.id}
                    onClick={(e) => onRowClick(e, table.id)}
                    className={cn(
                      'relative h-full',
                      drag?.moved &&
                        drag.mode === 'move' &&
                        drag.tableId === table.id &&
                        'bg-primary/5',
                      can('reservations.create') && 'cursor-copy',
                    )}
                    style={{
                      width,
                      backgroundImage: `repeating-linear-gradient(${locale.isRtl ? 'to left' : 'to right'}, transparent 0 ${SLOT_W * 4 - 1}px, hsl(var(--border)) ${SLOT_W * 4 - 1}px ${SLOT_W * 4}px)`,
                    }}
                  >
                    {(byTable.get(table.id) ?? []).map((r) => blockFor(r, table.id))}
                    {drag?.moved &&
                      drag.mode === 'move' &&
                      drag.tableId === table.id &&
                      drag.fromTable !== table.id &&
                      (() => {
                        const r = visible.find((x) => x.id === drag.id)
                        return r ? blockFor(r, table.id) : null
                      })()}
                  </div>
                </div>
              ))}
            </Fragment>
          ))}
          {isToday && nowMin >= open && nowMin <= close && (
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-0 top-8 z-20 w-px bg-destructive"
              style={{ insetInlineStart: LABEL_W + ((nowMin - open) / 15) * SLOT_W }}
            />
          )}
        </div>
      </div>
      {unassigned.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t p-3 text-xs">
          <span className="font-medium text-muted-foreground">
            {t('crm.reservations.unassigned')}:
          </span>
          {unassigned.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onOpen(r)}
              className={cn('rounded-md border-s-4 px-2 py-1', STATUS_BLOCK[r.status])}
            >
              {r.time} · {r.name}
            </button>
          ))}
        </div>
      )}
    </Card>
  )
}
