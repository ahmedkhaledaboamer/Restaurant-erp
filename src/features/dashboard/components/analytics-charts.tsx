/**
 * Analytics charts for the dashboard and the reports center (Recharts, themed from the design
 * tokens so light and dark come from the same CSS variables).
 *
 * RTL: the SVG is always laid out LTR (an inherited `direction: rtl` flips SVG text-anchor and
 * pushes axis labels into the plot). Mirroring comes from `reversed` on the category axis and the
 * value axis moving to the right; text labels are wrapped in RTL isolates so Arabic keeps its
 * word order. Legends and tooltips are HTML in the page direction.
 */
import type { ReactNode } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  type TooltipProps,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { useLocale } from '@/hooks/use-locale'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

/* ─── Palette: fixed colours per category, from the theme's chart tokens ─── */

export const SERIES_COLORS = [1, 2, 3, 4, 5].map((n) => `hsl(var(--chart-${n}))`)
export const seriesColor = (i: number) => SERIES_COLORS[i % SERIES_COLORS.length]!
export const MUTED_SERIES = 'hsl(var(--muted-foreground))'

export const CHANNEL_COLORS: Record<string, string> = {
  dine_in: SERIES_COLORS[0]!,
  takeaway: SERIES_COLORS[1]!,
  delivery: SERIES_COLORS[2]!,
  online: SERIES_COLORS[3]!,
  aggregator: SERIES_COLORS[4]!,
}
export const PAYMENT_COLORS: Record<string, string> = {
  card: SERIES_COLORS[0]!,
  cash: SERIES_COLORS[1]!,
  online: SERIES_COLORS[3]!,
  aggregator: SERIES_COLORS[4]!,
}
export const STATION_COLORS: Record<string, string> = {
  grill: SERIES_COLORS[2]!,
  cold: SERIES_COLORS[1]!,
  drinks: SERIES_COLORS[3]!,
  desserts: SERIES_COLORS[4]!,
}
export const MENU_CLASS_COLORS: Record<string, string> = {
  star: SERIES_COLORS[0]!,
  plowhorse: SERIES_COLORS[1]!,
  puzzle: SERIES_COLORS[3]!,
  dog: SERIES_COLORS[4]!,
}

const AXIS = 'hsl(var(--muted-foreground))'
const GRID = 'hsl(var(--border))'
const tick = { fill: AXIS, fontSize: 11 }
export const compactNumber = (n: number) =>
  formatNumber(n, { notation: 'compact', maximumFractionDigits: 1 })
const isolate = (isRtl: boolean) => (s: string) => (isRtl ? `\u2067${s}\u2069` : s)

function Frame({
  label,
  height,
  children,
}: {
  label: string
  height: number
  children: ReactNode
}) {
  return (
    <figure role="img" aria-label={label} style={{ height }} className="w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </figure>
  )
}

function Swatch({ color, dashed }: { color: string; dashed?: boolean }) {
  return dashed ? (
    <span className="w-3 border-t-2 border-dashed" style={{ borderColor: color }} aria-hidden />
  ) : (
    <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} aria-hidden />
  )
}

/* ─── Multi-series chart ─────────────────────────────────────────────────── */

export interface SeriesDef {
  key: string
  label: string
  color: string
  kind?: 'bar' | 'line' | 'area'
  dashed?: boolean
  /** Bars with the same stack id are stacked */
  stack?: string
}

export type SeriesRow = { label: string; title?: string } & Record<
  string,
  string | number | null | undefined
>

function SeriesTooltip({
  active,
  payload,
  series,
  format,
}: TooltipProps<number, string> & { series: SeriesDef[]; format: (n: number) => string }) {
  const { isRtl } = useLocale()
  const row = payload?.[0]?.payload as SeriesRow | undefined
  if (!active || !row) return null
  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-elevated"
    >
      <div className="mb-1 font-medium">{row.title ?? row.label}</div>
      {series.map((s) => {
        const v = row[s.key]
        if (v == null) return null
        return (
          <div key={s.key} className="flex items-center gap-2 text-muted-foreground">
            <Swatch color={s.color} dashed={s.dashed} />
            <span>{s.label}</span>
            <span className="num ms-auto ps-3 font-medium text-foreground">
              {format(Number(v))}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function SeriesLegend({ series, className }: { series: SeriesDef[]; className?: string }) {
  if (series.length < 2) return null
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <Swatch color={s.color} dashed={s.dashed} />
          {s.label}
        </li>
      ))}
    </ul>
  )
}

export function SeriesChart({
  data,
  series,
  label,
  format,
  axisFormat = compactNumber,
  height = 260,
  legend = true,
}: {
  data: SeriesRow[]
  series: SeriesDef[]
  label: string
  format: (n: number) => string
  axisFormat?: (n: number) => string
  height?: number
  legend?: boolean
}) {
  const { isRtl } = useLocale()
  const text = isolate(isRtl)
  const hasBars = series.some((s) => (s.kind ?? 'bar') === 'bar')
  return (
    <div className="space-y-2">
      {legend && <SeriesLegend series={series} />}
      <Frame label={label} height={height}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <defs>
            {series
              .filter((s) => s.kind === 'area')
              .map((s) => (
                <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                </linearGradient>
              ))}
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey="label"
            reversed={isRtl}
            tick={tick}
            tickFormatter={(v: string) => text(String(v))}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis
            orientation={isRtl ? 'right' : 'left'}
            tick={tick}
            tickFormatter={axisFormat}
            axisLine={false}
            tickLine={false}
            width={52}
          />
          <Tooltip
            cursor={
              hasBars
                ? { fill: 'hsl(var(--muted) / 0.6)' }
                : { stroke: AXIS, strokeDasharray: '3 3' }
            }
            content={<SeriesTooltip series={series} format={format} />}
          />
          {series.map((s) => {
            const kind = s.kind ?? 'bar'
            if (kind === 'bar')
              return (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  stackId={s.stack}
                  radius={s.stack ? 0 : [4, 4, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              )
            if (kind === 'area')
              return (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2}
                  fill={`url(#fill-${s.key})`}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                  isAnimationActive={false}
                />
              )
            return (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={s.dashed ? 1.5 : 2}
                strokeDasharray={s.dashed ? '5 4' : undefined}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                connectNulls
                isAnimationActive={false}
              />
            )
          })}
        </ComposedChart>
      </Frame>
    </div>
  )
}

/* ─── Donut ──────────────────────────────────────────────────────────────── */

export interface DonutDatum {
  key: string
  label: string
  value: number
  color: string
}

export function DonutChart({
  data,
  label,
  format,
  share,
  center,
}: {
  data: DonutDatum[]
  label: string
  format: (n: number) => string
  /** Formats a 0–100 share */
  share: (pct: number) => string
  center?: { value: string; caption: string }
}) {
  const { isRtl } = useLocale()
  const total = data.reduce((s, d) => s + d.value, 0)
  const shown = data.filter((d) => d.value > 0)
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative size-44 shrink-0">
        <Frame label={label} height={176}>
          <PieChart>
            <Tooltip
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as DonutDatum | undefined
                if (!active || !d) return null
                return (
                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-elevated"
                  >
                    <div className="flex items-center gap-2 font-medium">
                      <Swatch color={d.color} />
                      {d.label}
                    </div>
                    <div className="num mt-0.5 text-muted-foreground">
                      {format(d.value)} · {share(total ? (d.value / total) * 100 : 0)}
                    </div>
                  </div>
                )
              }}
            />
            <Pie
              data={shown}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={shown.length > 1 ? 2 : 0}
              stroke="hsl(var(--card))"
              strokeWidth={2}
              isAnimationActive={false}
              rootTabIndex={-1}
            >
              {shown.map((d) => (
                <Cell key={d.key} fill={d.color} aria-label={`${d.label}: ${format(d.value)}`} />
              ))}
            </Pie>
          </PieChart>
        </Frame>
        {center && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="num text-sm font-semibold">{center.value}</span>
            <span className="text-[11px] text-muted-foreground">{center.caption}</span>
          </div>
        )}
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-2">
            <Swatch color={d.color} />
            <span className="min-w-0 flex-1 truncate">{d.label}</span>
            <span className="num text-muted-foreground">
              {share(total ? (d.value / total) * 100 : 0)}
            </span>
            <span className="num w-28 text-end font-medium">{format(d.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ─── Heatmap (HTML grid: readable, keyboard-free, mirrors with the page) ── */

export interface HeatmapRow {
  label: string
  cells: { hour: number; average: number; intensity: number }[]
}

export function Heatmap({
  rows,
  hours,
  label,
  format,
  hourLabel,
}: {
  rows: HeatmapRow[]
  hours: number[]
  label: string
  format: (n: number) => string
  hourLabel: (h: number) => string
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-[11px]" aria-label={label}>
        <thead>
          <tr>
            <th className="w-12" />
            {hours.map((h) => (
              <th
                key={h}
                scope="col"
                className="num px-0.5 pb-1 text-center font-normal text-muted-foreground"
              >
                {hourLabel(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th
                scope="row"
                className="whitespace-nowrap pe-2 text-start font-normal text-muted-foreground"
              >
                {r.label}
              </th>
              {r.cells.map((c) => (
                <td
                  key={c.hour}
                  title={`${r.label} ${hourLabel(c.hour)} · ${format(c.average)}`}
                  aria-label={`${r.label} ${hourLabel(c.hour)}: ${format(c.average)}`}
                  className="h-7 min-w-7 rounded-[4px]"
                  style={{
                    background:
                      c.average > 0
                        ? `hsl(var(--chart-1) / ${(0.1 + c.intensity * 0.85).toFixed(2)})`
                        : 'hsl(var(--muted) / 0.5)',
                  }}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ─── Quadrant scatter (menu engineering) ───────────────────────────────── */

export interface QuadrantPoint {
  key: string
  label: string
  x: number
  y: number
  group: string
}

export function QuadrantScatter({
  points,
  xThreshold,
  yThreshold,
  xLabel,
  yLabel,
  label,
  formatX,
  formatY,
  groupLabel,
  quadrantLabels,
  height = 380,
}: {
  points: QuadrantPoint[]
  xThreshold: number
  yThreshold: number
  xLabel: string
  yLabel: string
  label: string
  formatX: (n: number) => string
  formatY: (n: number) => string
  groupLabel: (g: string) => string
  /** top-left, top-right, bottom-left, bottom-right (in reading order) */
  quadrantLabels: [string, string, string, string]
  height?: number
}) {
  const { isRtl } = useLocale()
  const text = isolate(isRtl)
  const groups = [...new Set(points.map((p) => p.group))]
  const xMax = Math.max(xThreshold * 2, ...points.map((p) => p.x)) * 1.05
  const yMax = Math.max(yThreshold * 2, ...points.map((p) => p.y)) * 1.05
  const yMin = Math.min(0, ...points.map((p) => p.y))
  const [tl, tr, bl, br] = quadrantLabels
  // In RTL the x axis is reversed, so the "start" side is on the right
  const left = (a: string, b: string) => (isRtl ? b : a)
  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {groups.map((g) => (
          <li key={g} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full"
              style={{ background: MENU_CLASS_COLORS[g] ?? seriesColor(0) }}
              aria-hidden
            />
            {groupLabel(g)}
          </li>
        ))}
      </ul>
      <Frame label={label} height={height}>
        <ScatterChart margin={{ top: 12, right: 16, bottom: 24, left: 16 }}>
          <CartesianGrid stroke={GRID} />
          <ReferenceArea
            x1={xThreshold}
            x2={xMax}
            y1={yThreshold}
            y2={yMax}
            fill={MENU_CLASS_COLORS.star}
            fillOpacity={0.06}
          />
          <ReferenceArea
            x1={0}
            x2={xThreshold}
            y1={yMin}
            y2={yThreshold}
            fill={MENU_CLASS_COLORS.dog}
            fillOpacity={0.06}
          />
          <XAxis
            type="number"
            dataKey="x"
            name={xLabel}
            domain={[0, xMax]}
            reversed={isRtl}
            tick={tick}
            tickFormatter={(v: number) => formatX(v)}
            axisLine={false}
            tickLine={false}
            label={{
              value: text(xLabel),
              position: 'insideBottom',
              offset: -16,
              fill: AXIS,
              fontSize: 11,
            }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={yLabel}
            domain={[yMin, yMax]}
            orientation={isRtl ? 'right' : 'left'}
            tick={tick}
            tickFormatter={(v: number) => formatY(v)}
            axisLine={false}
            tickLine={false}
            width={56}
            label={{
              value: text(yLabel),
              angle: -90,
              position: isRtl ? 'insideRight' : 'insideLeft',
              fill: AXIS,
              fontSize: 11,
            }}
          />
          <ZAxis range={[60, 60]} />
          <ReferenceLine x={xThreshold} stroke={AXIS} strokeDasharray="4 4" />
          <ReferenceLine y={yThreshold} stroke={AXIS} strokeDasharray="4 4" />
          <ReferenceLine
            y={yMax}
            stroke="none"
            label={{
              value: text(left(tl, tr)),
              position: 'insideTopLeft',
              fill: AXIS,
              fontSize: 11,
            }}
          />
          <ReferenceLine
            y={yMax}
            stroke="none"
            label={{
              value: text(left(tr, tl)),
              position: 'insideTopRight',
              fill: AXIS,
              fontSize: 11,
            }}
          />
          <ReferenceLine
            y={yMin}
            stroke="none"
            label={{
              value: text(left(bl, br)),
              position: 'insideBottomLeft',
              fill: AXIS,
              fontSize: 11,
            }}
          />
          <ReferenceLine
            y={yMin}
            stroke="none"
            label={{
              value: text(left(br, bl)),
              position: 'insideBottomRight',
              fill: AXIS,
              fontSize: 11,
            }}
          />
          <Tooltip
            cursor={{ strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as QuadrantPoint | undefined
              if (!active || !p) return null
              return (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-elevated"
                >
                  <div className="font-medium">{p.label}</div>
                  <div className="text-muted-foreground">{groupLabel(p.group)}</div>
                  <div className="num mt-1">
                    {xLabel}: {formatX(p.x)}
                  </div>
                  <div className="num">
                    {yLabel}: {formatY(p.y)}
                  </div>
                </div>
              )
            }}
          />
          {groups.map((g) => (
            <Scatter
              key={g}
              name={groupLabel(g)}
              data={points.filter((p) => p.group === g)}
              fill={MENU_CLASS_COLORS[g] ?? seriesColor(0)}
              fillOpacity={0.85}
              isAnimationActive={false}
            />
          ))}
        </ScatterChart>
      </Frame>
    </div>
  )
}
