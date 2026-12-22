import {
  DndContext,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
} from '@dnd-kit/core'
import { Link, useBlocker } from '@tanstack/react-router'
import {
  ArrowLeft,
  Copy,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { useFloor } from '@/features/orders/api/use-ops'
import { useOpsBranchId } from '@/features/orders/api/use-ops-branch'
import { Stepper } from '@/features/orders/components/num-pad'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { useTableActions } from '../api/use-tables'
import {
  FLOOR_HEIGHT,
  FLOOR_WIDTH,
  floorAreaSchema,
  floorLayoutSchema,
  GRID,
  TABLE_SHAPES,
  type FloorArea,
  type FloorLayout,
  type FloorTable,
  type FloorView,
  type TableShape,
} from '../schemas/table.schema'
import { pct, shapeRadius } from './floor-canvas'

const DEFAULT_SIZE: Record<TableShape, [number, number]> = {
  round: [90, 90],
  square: [90, 90],
  rect: [150, 90],
}
const MIN_SIZE = 40
const MAX_SIZE = 320

const snap = (v: number) => Math.round(v / GRID) * GRID
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
let sequence = 0
const newId = (prefix: string) => `${prefix}_new_${Date.now().toString(36)}${++sequence}`

function toLayout(floor: FloorView, branchId: string): FloorLayout {
  return {
    branchId,
    areas: floor.areas.map(({ id, nameEn, nameAr }) => ({ id, nameEn, nameAr })),
    tables: floor.tables.map(
      ({ id, areaId, number, seats, shape, x, y, width, height, rotation }) => ({
        id,
        areaId,
        number,
        seats,
        shape,
        x,
        y,
        width,
        height,
        rotation,
      }),
    ),
  }
}

interface Drag {
  id: string
  kind: 'move' | 'resize'
  dx: number
  dy: number
}

/** The table's geometry while it is being dragged or resized (snapped to the grid, kept on the canvas). */
function geometry(table: FloorTable, drag: Drag | null): FloorTable {
  if (!drag || drag.id !== table.id) return table
  if (drag.kind === 'move')
    return {
      ...table,
      x: clamp(snap(table.x + drag.dx), 0, FLOOR_WIDTH - table.width),
      y: clamp(snap(table.y + drag.dy), 0, FLOOR_HEIGHT - table.height),
    }
  return {
    ...table,
    width: clamp(snap(table.width + drag.dx), MIN_SIZE, Math.min(MAX_SIZE, FLOOR_WIDTH - table.x)),
    height: clamp(
      snap(table.height + drag.dy),
      MIN_SIZE,
      Math.min(MAX_SIZE, FLOOR_HEIGHT - table.y),
    ),
  }
}

/** Manager-only floor plan editor: drag, resize, rotate, add/remove tables and areas, then save. */
export function FloorEditorPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('tables.editor.title'))
  const confirm = useConfirm()
  const branchId = useOpsBranchId() ?? ''
  const floor = useFloor()
  const { save } = useTableActions()
  const [draft, setDraft] = useState<FloorLayout | null>(null)
  const [areaId, setAreaId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [areaDialog, setAreaDialog] = useState<null | { area: FloorArea | null }>(null)
  const [scale, setScale] = useState(1)

  const server = useMemo(
    () => (floor.data ? toLayout(floor.data, branchId) : null),
    [floor.data, branchId],
  )
  const layout = draft ?? server
  const dirty = draft !== null
  const busyTables = useMemo(
    () => new Set(floor.data?.tables.filter((tb) => tb.orderIds.length > 0).map((tb) => tb.id)),
    [floor.data],
  )

  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  useBlocker({
    shouldBlockFn: async ({ next }) => {
      if (!dirtyRef.current) return false
      if (['/lock', '/login', '/pin'].some((p) => next.pathname.startsWith(p))) return false
      const discard = await confirm({
        title: t('common.discardTitle'),
        description: t('tables.editor.unsavedDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      return !discard
    },
    enableBeforeUnload: () => dirtyRef.current,
  })

  // Pixels on screen → units on the 1000 × 640 virtual canvas
  const observer = useRef<ResizeObserver | null>(null)
  const canvasRef = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!node) return
    observer.current = new ResizeObserver(([entry]) => {
      if (entry) setScale(entry.contentRect.width / FLOOR_WIDTH || 1)
    })
    observer.current.observe(node)
  }, [])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  if (floor.isError && !layout)
    return (
      <ErrorState
        error={floor.error}
        onRetry={() => void floor.refetch()}
        retrying={floor.isFetching}
      />
    )
  if (!layout)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="aspect-[1000/640] w-full rounded-2xl" />
      </div>
    )

  const area = layout.areas.find((a) => a.id === areaId) ?? layout.areas[0]!
  const tables = layout.tables.filter((tb) => tb.areaId === area.id)
  const selected = layout.tables.find((tb) => tb.id === selectedId && tb.areaId === area.id) ?? null
  const numberCounts = new Map<number, number>()
  for (const tb of layout.tables)
    numberCounts.set(tb.number, (numberCounts.get(tb.number) ?? 0) + 1)
  const duplicate = (n: number) => (numberCounts.get(n) ?? 0) > 1

  const edit = (fn: (l: FloorLayout) => FloorLayout) => setDraft((d) => fn(d ?? layout))
  const updateTable = (id: string, patch: Partial<FloorTable>) =>
    edit((l) => ({ ...l, tables: l.tables.map((tb) => (tb.id === id ? { ...tb, ...patch } : tb)) }))

  const parseId = (raw: string | number) => {
    const [kind, id] = String(raw).split(':') as ['move' | 'resize', string]
    return { kind, id }
  }
  const onDragMove = (e: DragMoveEvent) => {
    const { kind, id } = parseId(e.active.id)
    setDrag({ id, kind, dx: e.delta.x / scale, dy: e.delta.y / scale })
  }
  const onDragEnd = (e: DragEndEvent) => {
    const { kind, id } = parseId(e.active.id)
    const table = layout.tables.find((tb) => tb.id === id)
    setDrag(null)
    if (!table) return
    const next = geometry(table, { id, kind, dx: e.delta.x / scale, dy: e.delta.y / scale })
    if (
      next.x !== table.x ||
      next.y !== table.y ||
      next.width !== table.width ||
      next.height !== table.height
    )
      updateTable(id, { x: next.x, y: next.y, width: next.width, height: next.height })
  }

  const nextNumber = () => Math.max(0, ...layout.tables.map((tb) => tb.number)) + 1
  const addTable = (shape: TableShape = 'square') => {
    const [width, height] = DEFAULT_SIZE[shape]
    const offset = (tables.length % 8) * 30
    const table: FloorTable = {
      id: newId('tbl'),
      areaId: area.id,
      number: nextNumber(),
      seats: shape === 'round' ? 2 : shape === 'square' ? 4 : 6,
      shape,
      x: snap(clamp(40 + offset, 0, FLOOR_WIDTH - width)),
      y: snap(clamp(40 + offset, 0, FLOOR_HEIGHT - height)),
      width,
      height,
      rotation: 0,
    }
    edit((l) => ({ ...l, tables: [...l.tables, table] }))
    setSelectedId(table.id)
  }
  const duplicateTable = (table: FloorTable) => {
    const copy: FloorTable = {
      ...table,
      id: newId('tbl'),
      number: nextNumber(),
      x: clamp(table.x + 30, 0, FLOOR_WIDTH - table.width),
      y: clamp(table.y + 30, 0, FLOOR_HEIGHT - table.height),
    }
    edit((l) => ({ ...l, tables: [...l.tables, copy] }))
    setSelectedId(copy.id)
  }
  const removeTable = (table: FloorTable) => {
    edit((l) => ({ ...l, tables: l.tables.filter((tb) => tb.id !== table.id) }))
    setSelectedId(null)
  }
  const rotate = (table: FloorTable, by: number) => {
    let r = table.rotation + by
    if (r > 180) r -= 360
    if (r < -180) r += 360
    updateTable(table.id, { rotation: r })
  }

  const onCanvasKey = (e: KeyboardEvent) => {
    if (!selected) return
    const step = e.shiftKey ? GRID * 5 : GRID
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const move = moves[e.key]
    if (move) {
      e.preventDefault()
      updateTable(selected.id, {
        x: clamp(selected.x + move[0], 0, FLOOR_WIDTH - selected.width),
        y: clamp(selected.y + move[1], 0, FLOOR_HEIGHT - selected.height),
      })
    } else if (e.key === 'r' || e.key === 'R') {
      rotate(selected, e.shiftKey ? -15 : 15)
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !busyTables.has(selected.id)) {
      removeTable(selected)
    } else if (e.key === 'Escape') {
      setSelectedId(null)
    }
  }

  const deleteArea = async () => {
    if (tables.length > 0) {
      toast.error(t('tables.editor.areaNotEmpty'))
      return
    }
    const ok = await confirm({
      title: t('tables.editor.deleteAreaTitle'),
      description: t('tables.editor.deleteAreaDescription'),
      confirmLabel: t('common.delete'),
      destructive: true,
    })
    if (!ok) return
    edit((l) => ({ ...l, areas: l.areas.filter((a) => a.id !== area.id) }))
    setAreaId(null)
  }

  const onSave = () => {
    const dup = layout.tables.find((tb) => duplicate(tb.number))
    if (dup) {
      toast.error(t('tables.editor.duplicateNumber', { number: dup.number }))
      return
    }
    const parsed = floorLayoutSchema.safeParse(layout)
    if (!parsed.success) {
      toast.error(t('tables.editor.invalid'))
      return
    }
    save.mutate(parsed.data, {
      onSuccess: () => {
        setDraft(null)
        toast.success(t('tables.editor.saved'))
      },
    })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('tables.editor.title')}
        description={t('tables.editor.description')}
        leading={
          <Button asChild variant="ghost" size="icon" aria-label={t('common.back')}>
            <Link to="/tables">
              <ArrowLeft className="rtl:rotate-180" />
            </Link>
          </Button>
        }
        actions={
          <>
            {dirty && <Badge variant="warning">{t('common.unsavedChanges')}</Badge>}
            <Button
              variant="outline"
              size="lg"
              disabled={!dirty || save.isPending}
              onClick={() => {
                setDraft(null)
                setSelectedId(null)
              }}
            >
              <Undo2 />
              {t('tables.editor.discard')}
            </Button>
            <Button
              size="lg"
              disabled={!dirty}
              loading={save.isPending}
              onClick={onSave}
              data-testid="floor-save"
            >
              <Save />
              {t('common.save')}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-2 overflow-x-auto" role="tablist">
          {layout.areas.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={a.id === area.id}
              onClick={() => {
                setAreaId(a.id)
                setSelectedId(null)
              }}
              className={cn(
                'h-12 shrink-0 rounded-xl border px-5 text-sm font-semibold',
                a.id === area.id
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'bg-card hover:bg-muted',
              )}
            >
              <AreaName area={a} />
            </button>
          ))}
        </div>
        <Button variant="ghost" size="lg" onClick={() => setAreaDialog({ area: null })}>
          <Plus />
          {t('tables.editor.addArea')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-12"
          aria-label={t('tables.editor.renameArea')}
          onClick={() => setAreaDialog({ area })}
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-12 text-destructive"
          aria-label={t('tables.editor.deleteArea')}
          disabled={layout.areas.length < 2}
          onClick={() => void deleteArea()}
        >
          <Trash2 />
        </Button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-2">
          <div className="overflow-auto rounded-2xl border bg-card">
            <DndContext
              sensors={sensors}
              onDragStart={(e) => setSelectedId(parseId(e.active.id).id)}
              onDragMove={onDragMove}
              onDragEnd={onDragEnd}
              onDragCancel={() => setDrag(null)}
            >
              <div
                ref={canvasRef}
                dir="ltr"
                tabIndex={0}
                onKeyDown={onCanvasKey}
                onPointerDown={(e) => e.target === e.currentTarget && setSelectedId(null)}
                aria-label={t('tables.editor.canvas')}
                className="relative min-w-[680px] touch-none select-none bg-[linear-gradient(hsl(var(--border)/.6)_1px,transparent_1px),linear-gradient(90deg,hsl(var(--border)/.6)_1px,transparent_1px)] [background-size:2%_3.125%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                style={{ aspectRatio: `${FLOOR_WIDTH} / ${FLOOR_HEIGHT}` }}
                data-testid="floor-editor-canvas"
              >
                {tables.map((table) => (
                  <EditableTable
                    key={table.id}
                    table={geometry(table, drag)}
                    selected={table.id === selected?.id}
                    duplicate={duplicate(table.number)}
                    onSelect={() => setSelectedId(table.id)}
                  />
                ))}
              </div>
            </DndContext>
          </div>
          <p className="text-xs text-muted-foreground">{t('tables.editor.hint')}</p>
        </div>

        <aside
          className="space-y-4 rounded-2xl border bg-card p-4"
          aria-label={t('tables.editor.inspector')}
        >
          {selected ? (
            <TableInspector
              key={selected.id}
              table={selected}
              duplicate={duplicate(selected.number)}
              busy={busyTables.has(selected.id)}
              onChange={(patch) => updateTable(selected.id, patch)}
              onRotate={(by) => rotate(selected, by)}
              onDuplicate={() => duplicateTable(selected)}
              onRemove={() => removeTable(selected)}
            />
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-semibold">{t('tables.editor.addTable')}</p>
              <div className="grid grid-cols-3 gap-2">
                {TABLE_SHAPES.map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => addTable(shape)}
                    className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl border bg-background text-xs font-medium transition hover:border-primary hover:bg-primary/5"
                    data-testid={`floor-add-${shape}`}
                  >
                    <span
                      className={cn(
                        'border-2 border-primary/60 bg-primary/10',
                        shapeRadius(shape),
                        shape === 'rect' ? 'h-6 w-10' : 'size-7',
                      )}
                    />
                    {t(`tables.shape.${shape}`)}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t('tables.editor.selectHint')}</p>
              <p className="text-xs text-muted-foreground">
                {t('tables.editor.count', { count: tables.length })}
              </p>
            </div>
          )}
        </aside>
      </div>

      {areaDialog && (
        <AreaDialog
          area={areaDialog.area}
          onClose={() => setAreaDialog(null)}
          onSave={(value) => {
            if (areaDialog.area) {
              edit((l) => ({ ...l, areas: l.areas.map((a) => (a.id === value.id ? value : a)) }))
            } else {
              edit((l) => ({ ...l, areas: [...l.areas, value] }))
              setAreaId(value.id)
              setSelectedId(null)
            }
            setAreaDialog(null)
          }}
        />
      )}
    </div>
  )
}

function AreaName({ area }: { area: FloorArea }) {
  const { localized } = useLocale()
  return <>{localized(area)}</>
}

function EditableTable({
  table,
  selected,
  duplicate,
  onSelect,
}: {
  table: FloorTable
  selected: boolean
  duplicate: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const move = useDraggable({ id: `move:${table.id}` })
  const resize = useDraggable({ id: `resize:${table.id}` })
  return (
    <div
      className="absolute"
      style={{
        left: pct(table.x, FLOOR_WIDTH),
        top: pct(table.y, FLOOR_HEIGHT),
        width: pct(table.width, FLOOR_WIDTH),
        height: pct(table.height, FLOOR_HEIGHT),
        zIndex: move.isDragging || resize.isDragging ? 20 : selected ? 10 : undefined,
      }}
    >
      <button
        ref={move.setNodeRef}
        type="button"
        {...move.attributes}
        {...move.listeners}
        onClick={onSelect}
        aria-pressed={selected}
        className={cn(
          'absolute inset-0 grid cursor-grab touch-none place-items-center border-2 bg-background text-lg font-bold shadow-sm active:cursor-grabbing',
          shapeRadius(table.shape),
          selected ? 'border-primary bg-primary/10 ring-4 ring-primary/25' : 'border-foreground/25',
          duplicate && 'border-destructive text-destructive',
          move.isDragging && 'opacity-90 shadow-lg',
        )}
        style={{ transform: `rotate(${table.rotation}deg)` }}
        data-testid="editor-table"
      >
        <span className="sr-only">
          {`${t('tables.table', { number: table.number })} · ${t('tables.seats', { count: table.seats })}`}
        </span>
        <span
          aria-hidden
          style={{ transform: `rotate(${-table.rotation}deg)` }}
          className="flex flex-col items-center leading-tight"
        >
          {table.number}
          <span className="text-[10px] font-medium text-muted-foreground">
            {t('tables.seats', { count: table.seats })}
          </span>
        </span>
      </button>
      {selected && (
        <span
          ref={resize.setNodeRef}
          {...resize.attributes}
          {...resize.listeners}
          role="button"
          aria-label={t('tables.editor.resize')}
          className="absolute -bottom-5 -right-5 grid size-11 cursor-nwse-resize touch-none place-items-center"
          data-testid="editor-resize"
        >
          <span className="size-4 rounded-full border-2 border-background bg-primary shadow" />
        </span>
      )}
    </div>
  )
}

function TableInspector({
  table,
  duplicate,
  busy,
  onChange,
  onRotate,
  onDuplicate,
  onRemove,
}: {
  table: FloorTable
  duplicate: boolean
  busy: boolean
  onChange: (patch: Partial<FloorTable>) => void
  onRotate: (by: number) => void
  onDuplicate: () => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const [numberText, setNumberText] = useState(String(table.number))
  return (
    <div className="space-y-4" data-testid="table-inspector">
      <p className="text-sm font-semibold">{t('tables.table', { number: table.number })}</p>
      <div className="space-y-1.5">
        <Label htmlFor="table-number">{t('tables.editor.number')}</Label>
        <Input
          id="table-number"
          inputMode="numeric"
          className="h-12"
          value={numberText}
          aria-invalid={duplicate}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, '').slice(0, 3)
            setNumberText(raw)
            const n = Number(raw)
            if (n >= 1) onChange({ number: n })
          }}
        />
        {duplicate && <p className="text-xs text-destructive">{t('tables.editor.numberTaken')}</p>}
      </div>
      <div className="space-y-1.5">
        <Label className="block">{t('tables.editor.seats')}</Label>
        <Stepper
          value={table.seats}
          min={1}
          max={20}
          onChange={(seats) => onChange({ seats })}
          label={t('tables.editor.seats')}
        />
      </div>
      <div className="space-y-1.5">
        <Label>{t('tables.editor.shape')}</Label>
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
          {TABLE_SHAPES.map((shape) => (
            <button
              key={shape}
              type="button"
              role="radio"
              aria-checked={table.shape === shape}
              onClick={() => {
                const [width, height] = DEFAULT_SIZE[shape]
                onChange({
                  shape,
                  width,
                  height,
                  x: clamp(table.x, 0, FLOOR_WIDTH - width),
                  y: clamp(table.y, 0, FLOOR_HEIGHT - height),
                })
              }}
              className={cn(
                'h-12 rounded-xl border text-xs font-medium',
                table.shape === shape
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'bg-background',
              )}
            >
              {t(`tables.shape.${shape}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <Label>
          {t('tables.editor.rotation')}{' '}
          <span className="tabular-nums text-muted-foreground">{table.rotation}°</span>
        </Label>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="size-12"
            aria-label={t('tables.editor.rotateLeft')}
            onClick={() => onRotate(-15)}
          >
            <RotateCcw />
          </Button>
          <Slider
            className="flex-1"
            min={-180}
            max={180}
            step={5}
            value={[table.rotation]}
            onValueChange={([r]) => onChange({ rotation: r ?? 0 })}
            thumbLabels={[t('tables.editor.rotation')]}
          />
          <Button
            variant="outline"
            size="icon"
            className="size-12"
            aria-label={t('tables.editor.rotateRight')}
            onClick={() => onRotate(15)}
          >
            <RotateCw />
          </Button>
        </div>
      </div>
      <p className="text-xs tabular-nums text-muted-foreground">
        {t('tables.editor.size', { width: table.width, height: table.height })}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" onClick={onDuplicate}>
          <Copy />
          {t('tables.editor.duplicate')}
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="text-destructive"
          disabled={busy}
          onClick={onRemove}
          data-testid="editor-remove"
        >
          <Trash2 />
          {t('common.delete')}
        </Button>
      </div>
      {busy && <p className="text-xs text-muted-foreground">{t('tables.editor.busy')}</p>}
    </div>
  )
}

function AreaDialog({
  area,
  onClose,
  onSave,
}: {
  area: FloorArea | null
  onClose: () => void
  onSave: (area: FloorArea) => void
}) {
  const { t } = useTranslation()
  const [nameEn, setNameEn] = useState(area?.nameEn ?? '')
  const [nameAr, setNameAr] = useState(area?.nameAr ?? '')
  const [errors, setErrors] = useState<Partial<Record<'nameEn' | 'nameAr', string>>>({})
  const submit = () => {
    const parsed = floorAreaSchema.safeParse({ id: area?.id ?? newId('area'), nameEn, nameAr })
    if (!parsed.success) {
      const fields = parsed.error.flatten().fieldErrors
      setErrors({ nameEn: fields.nameEn?.[0], nameAr: fields.nameAr?.[0] })
      return
    }
    onSave(parsed.data)
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {area ? t('tables.editor.renameArea') : t('tables.editor.addArea')}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="area-en">{t('tables.editor.areaNameEn')}</Label>
            <Input
              id="area-en"
              dir="ltr"
              className="h-12"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              aria-invalid={Boolean(errors.nameEn)}
            />
            {errors.nameEn && <p className="text-xs text-destructive">{t(errors.nameEn)}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="area-ar">{t('tables.editor.areaNameAr')}</Label>
            <Input
              id="area-ar"
              dir="rtl"
              className="h-12"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              aria-invalid={Boolean(errors.nameAr)}
            />
            {errors.nameAr && <p className="text-xs text-destructive">{t(errors.nameAr)}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="lg">
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
