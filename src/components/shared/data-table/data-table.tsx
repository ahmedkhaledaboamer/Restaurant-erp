import type { UseQueryResult } from '@tanstack/react-query'
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  type RowSelectionState,
  type SortingState,
  type Updater,
  useReactTable,
  type Row,
} from '@tanstack/react-table'
import { type LucideIcon, RefreshCw, Search, SearchX, X } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useDebouncedValue } from '@/hooks/use-debounce'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/services/api/types'
import { BulkActionsBar } from './bulk-actions-bar'
import { ColumnHeader } from './column-header'
import { toExportColumns } from './export'
import { ExportMenu } from './export-menu'
import { FilterBar } from './filter-bar'
import { Pagination } from './pagination'
import { SavedViewsMenu } from './saved-views'
import { type FilterDef, isFilterActive, type TableQueryState } from './types'
import { useTablePrefs } from './use-table-prefs'
import { ViewOptions } from './view-options'

type ListQueryResult<T> = Pick<
  UseQueryResult<Paginated<T>>,
  'data' | 'isPending' | 'isFetching' | 'isError' | 'error' | 'refetch' | 'isRefetching'
>

export interface DataTableProps<TData> {
  /** Stable id: used to persist column prefs and saved views */
  tableId: string
  columns: ColumnDef<TData>[]
  query: ListQueryResult<TData>
  state: TableQueryState
  onStateChange: (next: TableQueryState) => void
  getRowId: (row: TData) => string
  filters?: FilterDef[]
  searchPlaceholder?: string
  onRowClick?: (row: TData) => void
  enableSelection?: boolean
  renderBulkActions?: (rows: TData[], clear: () => void) => ReactNode
  emptyState?: { icon?: LucideIcon; title: ReactNode; description?: ReactNode; action?: ReactNode }
  exportOptions?: { fileName: string; fetchAll?: (state: TableQueryState) => Promise<TData[]> }
  defaultHiddenColumns?: string[]
  toolbarExtra?: ReactNode
  /** Hide the toolbar (search/filters/views/export) — e.g. for embedded tables */
  minimal?: boolean
  /** Alternative body (e.g. a card grid) for the loaded rows; loading/empty/error stay tabular */
  renderGrid?: (rows: Row<TData>[]) => ReactNode
  className?: string
  ariaLabel?: string
}

const EMPTY: never[] = []

export function DataTable<TData>({
  tableId,
  columns,
  query,
  state,
  onStateChange,
  getRowId,
  filters = [],
  searchPlaceholder,
  onRowClick,
  enableSelection = false,
  renderBulkActions,
  emptyState,
  exportOptions,
  defaultHiddenColumns = [],
  toolbarExtra,
  minimal = false,
  renderGrid,
  className,
  ariaLabel,
}: DataTableProps<TData>) {
  const { t, i18n } = useTranslation()
  const density = useAppSelector((s) => s.ui.tableDensity)
  const stateRef = useRef(state)
  stateRef.current = state

  /* ─── Column prefs (visibility + order), persisted ─── */
  const { prefs, setPrefs, reset } = useTablePrefs(tableId, {
    columnVisibility: Object.fromEntries(defaultHiddenColumns.map((id) => [id, false])),
  })

  /* ─── Selection (current page) ─── */
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const queryKey = JSON.stringify(state)
  useEffect(() => setRowSelection({}), [queryKey])

  /* ─── Debounced global search ─── */
  const [search, setSearch] = useState(state.q)
  const debounced = useDebouncedValue(search, 350)
  const lastPushed = useRef(state.q)
  useEffect(() => {
    if (debounced === lastPushed.current) return
    lastPushed.current = debounced
    onStateChange({ ...stateRef.current, q: debounced, page: 1 })
  }, [debounced, onStateChange])
  useEffect(() => {
    if (state.q !== lastPushed.current) {
      lastPushed.current = state.q
      setSearch(state.q)
    }
  }, [state.q])

  const allColumns = useMemo<ColumnDef<TData>[]>(() => {
    if (!enableSelection) return columns
    const select: ColumnDef<TData> = {
      id: '__select',
      meta: { fixed: true, headerClassName: 'w-10', cellClassName: 'w-10' },
      enableSorting: false,
      enableHiding: false,
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected()
              ? true
              : table.getIsSomePageRowsSelected()
                ? 'indeterminate'
                : false
          }
          onCheckedChange={(v) => table.toggleAllPageRowsSelected(Boolean(v))}
          aria-label={t('table.selectAll')}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
          onClick={(e) => e.stopPropagation()}
          aria-label={t('table.selectRow')}
        />
      ),
    }
    return [select, ...columns]
  }, [columns, enableSelection, t])

  const data = query.data?.data ?? (EMPTY as TData[])
  const total = query.data?.meta.total ?? 0
  const pageCount = query.data?.meta.pageCount ?? 1

  const table = useReactTable<TData>({
    data,
    columns: allColumns,
    getRowId: (row) => getRowId(row),
    state: {
      sorting: state.sorting,
      pagination: { pageIndex: state.page - 1, pageSize: state.pageSize },
      columnVisibility: prefs.columnVisibility,
      columnOrder: prefs.columnOrder.length
        ? ['__select', ...prefs.columnOrder.filter((id) => id !== '__select')]
        : [],
      rowSelection,
    },
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    rowCount: total,
    enableRowSelection: enableSelection,
    enableMultiSort: true,
    maxMultiSortColCount: 3,
    onSortingChange: (updater: Updater<SortingState>) => {
      const sorting = typeof updater === 'function' ? updater(state.sorting) : updater
      onStateChange({ ...state, sorting, page: 1 })
    },
    onColumnVisibilityChange: (updater) =>
      setPrefs((p) => ({
        ...p,
        columnVisibility: typeof updater === 'function' ? updater(p.columnVisibility) : updater,
      })),
    onColumnOrderChange: (updater) =>
      setPrefs((p) => {
        const current = p.columnOrder.length
          ? p.columnOrder
          : table.getAllLeafColumns().map((c) => c.id)
        return { ...p, columnOrder: typeof updater === 'function' ? updater(current) : updater }
      }),
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
  })

  const hasQuery = Boolean(state.q) || filters.some((f) => isFilterActive(state.filters[f.id]))
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original)
  const visibleColumnCount = table.getVisibleLeafColumns().length
  const cellPadding = density === 'compact' ? 'py-1.5' : 'py-3'
  const sortCount = state.sorting.length

  const clearQuery = () => {
    setSearch('')
    onStateChange({ ...state, q: '', filters: {}, page: 1 })
  }

  const isInteractive = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    Boolean(
      target.closest(
        'button, a, input, label, [role="checkbox"], [role="menuitem"], [data-no-row-click]',
      ),
    )

  /* ─── Body ─── */
  let body: ReactNode
  if (query.isPending) {
    body = Array.from({ length: Math.min(state.pageSize, 8) }).map((_, i) => (
      <TableRow key={i} className="hover:bg-transparent">
        {table.getVisibleLeafColumns().map((col, j) => (
          <TableCell key={col.id} className={cellPadding}>
            <Skeleton
              className={cn(
                'h-4',
                j === 0 && enableSelection
                  ? 'size-4'
                  : j % 3 === 0
                    ? 'w-40'
                    : j % 3 === 1
                      ? 'w-24'
                      : 'w-16',
              )}
              style={{ animationDelay: `${i * 60}ms` }}
            />
          </TableCell>
        ))}
      </TableRow>
    ))
  } else if (query.isError && !query.data) {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={visibleColumnCount}>
          <ErrorState
            error={query.error}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
            compact
          />
        </TableCell>
      </TableRow>
    )
  } else if (total === 0) {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={visibleColumnCount}>
          {hasQuery || !emptyState ? (
            <EmptyState
              compact
              icon={SearchX}
              title={t('table.noResultsTitle')}
              description={t('table.noResultsDescription')}
              action={
                hasQuery && (
                  <Button variant="outline" onClick={clearQuery}>
                    <X />
                    {t('table.clearFilters')}
                  </Button>
                )
              }
            />
          ) : (
            <EmptyState compact {...emptyState} />
          )}
        </TableCell>
      </TableRow>
    )
  } else {
    body = table.getRowModel().rows.map((row) => (
      <TableRow
        key={row.id}
        data-state={row.getIsSelected() ? 'selected' : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        className={cn(
          onRowClick && 'cursor-pointer focus-visible:bg-muted/60 focus-visible:outline-none',
        )}
        onClick={(e) => {
          if (onRowClick && !isInteractive(e.target)) onRowClick(row.original)
        }}
        onKeyDown={(e) => {
          if (onRowClick && e.key === 'Enter' && e.target === e.currentTarget)
            onRowClick(row.original)
        }}
      >
        {row.getVisibleCells().map((cell) => {
          const meta = cell.column.columnDef.meta
          return (
            <TableCell
              key={cell.id}
              className={cn(
                cellPadding,
                meta?.align === 'end' && 'text-end',
                meta?.align === 'center' && 'text-center',
                meta?.cellClassName,
              )}
            >
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </TableCell>
          )
        })}
      </TableRow>
    ))
  }

  return (
    <div className={cn('overflow-hidden rounded-xl border bg-card shadow-card', className)}>
      {!minimal && (
        <div className="flex flex-col gap-3 border-b p-3 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
              placeholder={searchPlaceholder ?? t('table.search')}
              aria-label={searchPlaceholder ?? t('table.search')}
              leading={<Search />}
              trailing={
                search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="grid size-6 place-items-center rounded hover:bg-accent"
                    aria-label={t('common.clear')}
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null
              }
              containerClassName="w-full sm:w-64"
              className="h-8"
            />
            {filters.length > 0 && (
              <FilterBar
                filters={filters}
                value={state.filters}
                onChange={(next) => onStateChange({ ...state, filters: next, page: 1 })}
              />
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {toolbarExtra}
            <SavedViewsMenu
              tableId={tableId}
              state={state}
              prefs={prefs}
              onApply={(view) => {
                setPrefs({ columnVisibility: view.columnVisibility, columnOrder: view.columnOrder })
                onStateChange(view.state)
              }}
            />
            <ViewOptions table={table} onReset={reset} />
            {exportOptions && (
              <ExportMenu
                fileName={exportOptions.fileName}
                total={total}
                pageRows={data}
                fetchAll={exportOptions.fetchAll ? () => exportOptions.fetchAll!(state) : undefined}
                getColumns={() =>
                  toExportColumns(
                    columns,
                    table.getVisibleLeafColumns().map((c) => c.id),
                  )
                }
                rtl={i18n.language === 'ar'}
              />
            )}
          </div>
        </div>
      )}

      {query.isError && query.data && (
        <div className="flex items-center justify-between gap-3 border-b bg-destructive/5 px-4 py-2 text-sm text-destructive">
          <span>{getErrorMessage(query.error)}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void query.refetch()}
            className="text-destructive"
          >
            <RefreshCw />
            {t('common.retry')}
          </Button>
        </div>
      )}

      <div className="relative">
        {query.isFetching && !query.isPending && (
          <div
            className="absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-primary/10"
            role="progressbar"
            aria-label={t('common.loading')}
          >
            <div className="h-full w-full origin-left animate-indeterminate bg-primary" />
          </div>
        )}
        {renderGrid && !query.isPending && !(query.isError && !query.data) && total > 0 ? (
          <div
            className={cn(
              'max-h-[calc(100dvh-17rem)] min-h-[260px] overflow-auto p-4 transition-opacity duration-200',
              query.isFetching && 'opacity-60',
            )}
            aria-busy={query.isFetching}
          >
            {renderGrid(table.getRowModel().rows)}
          </div>
        ) : (
          <div className="max-h-[calc(100dvh-17rem)] min-h-[260px] overflow-auto">
            <Table aria-label={ariaLabel} aria-busy={query.isFetching}>
              <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_hsl(var(--border))] [&_tr]:border-b-0">
                {table.getHeaderGroups().map((group) => (
                  <TableRow key={group.id} className="hover:bg-transparent">
                    {group.headers.map((header) => {
                      const meta = header.column.columnDef.meta
                      const def = meta?.filterId
                        ? filters.find((f) => f.id === meta.filterId)
                        : undefined
                      const custom = typeof header.column.columnDef.header === 'function'
                      const sorted = header.column.getIsSorted()
                      return (
                        <TableHead
                          key={header.id}
                          aria-sort={
                            !header.column.getCanSort()
                              ? undefined
                              : sorted === 'asc'
                                ? 'ascending'
                                : sorted === 'desc'
                                  ? 'descending'
                                  : 'none'
                          }
                          className={cn(
                            meta?.align === 'end' && 'text-end',
                            meta?.align === 'center' && 'text-center',
                            meta?.headerClassName,
                          )}
                        >
                          {header.isPlaceholder ? null : custom ? (
                            flexRender(header.column.columnDef.header, header.getContext())
                          ) : (
                            <ColumnHeader
                              column={header.column}
                              title={
                                meta?.label ?? String(header.column.columnDef.header ?? header.id)
                              }
                              sortCount={sortCount}
                              filter={
                                def && {
                                  def,
                                  value: state.filters[def.id],
                                  onChange: (v) =>
                                    onStateChange({
                                      ...state,
                                      filters: { ...state.filters, [def.id]: v },
                                      page: 1,
                                    }),
                                }
                              }
                            />
                          )}
                        </TableHead>
                      )
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody
                className={cn(
                  'transition-opacity duration-200',
                  query.isFetching && !query.isPending && 'opacity-60',
                )}
              >
                {body}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {!query.isPending && total > 0 && (
        <Pagination
          page={Math.min(state.page, pageCount)}
          pageSize={state.pageSize}
          total={total}
          pageCount={pageCount}
          onPageChange={(page) => onStateChange({ ...state, page })}
          onPageSizeChange={(pageSize) => onStateChange({ ...state, pageSize, page: 1 })}
        />
      )}

      {enableSelection && renderBulkActions && (
        <BulkActionsBar count={selectedRows.length} onClear={() => setRowSelection({})}>
          {renderBulkActions(selectedRows, () => setRowSelection({}))}
        </BulkActionsBar>
      )}
    </div>
  )
}
