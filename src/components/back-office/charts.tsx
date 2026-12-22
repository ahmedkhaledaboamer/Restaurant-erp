/**
 * Recharts, themed from the design tokens (light + dark come from the same CSS variables) and
 * mirrored for RTL. Single-series charts: one hue, no legend, hairline grid, 4px rounded bar ends,
 * hover tooltip per mark; a dashed neutral reference line marks thresholds.
 */
import type { ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  type TooltipProps,
  XAxis,
  YAxis,
} from 'recharts'
import { useLocale } from '@/hooks/use-locale'
import { formatNumber } from '@/lib/format'

export const CHART = {
  series: 'hsl(var(--chart-1))',
  grid: 'hsl(var(--border))',
  axis: 'hsl(var(--muted-foreground))',
  reference: 'hsl(var(--muted-foreground))',
  cursor: 'hsl(var(--muted) / 0.6)',
}

const tick = { fill: CHART.axis, fontSize: 11 }

export interface ChartDatum {
  key: string
  label: string
  value: number
  /** Longer label for the tooltip */
  title?: string
}

function TooltipBox({
  active,
  payload,
  format,
}: TooltipProps<number, string> & { format: (n: number) => string }) {
  const { isRtl } = useLocale()
  const datum = payload?.[0]?.payload as ChartDatum | undefined
  if (!active || !datum) return null
  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-elevated"
    >
      <div className="font-medium">{datum.title ?? datum.label}</div>
      <div className="num mt-0.5 flex items-center gap-2 text-muted-foreground">
        <span className="size-2 rounded-sm" style={{ background: CHART.series }} aria-hidden />
        {format(datum.value)}
      </div>
    </div>
  )
}

function Frame({
  label,
  height,
  children,
}: {
  label: string
  height: number
  children: ReactNode
}) {
  // The SVG is laid out LTR on purpose: an inherited `direction: rtl` flips SVG text-anchor, which
  // pushes axis labels into the plot. RTL mirroring comes from axis orientation and `reversed`.
  return (
    <figure role="img" aria-label={label} style={{ height }} className="w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </figure>
  )
}

const compact = (n: number) => formatNumber(n, { notation: 'compact', maximumFractionDigits: 1 })
const CATEGORY_CHARS = 18
const clip = (s: string) => (s.length > CATEGORY_CHARS ? `${s.slice(0, CATEGORY_CHARS - 1)}…` : s)
/** Text labels keep their RTL word order inside the LTR SVG (RLI … PDI isolate). */
const isolate = (isRtl: boolean) => (s: string) => (isRtl ? `\u2067${s}\u2069` : s)

/** Ranked horizontal bars (category names readable at any length). */
export function HBarChart({
  data,
  label,
  format,
  axisFormat = compact,
  threshold,
  thresholdLabel,
  height,
}: {
  data: ChartDatum[]
  label: string
  format: (n: number) => string
  axisFormat?: (n: number) => string
  threshold?: number
  thresholdLabel?: string
  height?: number
}) {
  const { isRtl } = useLocale()
  const text = isolate(isRtl)
  const h = height ?? Math.max(160, data.length * 34 + (threshold != null ? 56 : 40))
  return (
    <Frame label={label} height={h}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: threshold != null ? 24 : 8, right: 16, bottom: 0, left: 16 }}
      >
        <CartesianGrid horizontal={false} stroke={CHART.grid} strokeDasharray="0" />
        <XAxis
          type="number"
          reversed={isRtl}
          tick={tick}
          tickFormatter={axisFormat}
          axisLine={false}
          tickLine={false}
          domain={[0, (max: number) => Math.max(max, threshold ?? 0) * 1.1]}
        />
        <YAxis
          type="category"
          dataKey="label"
          orientation={isRtl ? 'right' : 'left'}
          width={132}
          tick={tick}
          tickFormatter={(v: string) => text(clip(String(v)))}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip cursor={{ fill: CHART.cursor }} content={<TooltipBox format={format} />} />
        <Bar
          dataKey="value"
          fill={CHART.series}
          barSize={16}
          radius={isRtl ? [4, 0, 0, 4] : [0, 4, 4, 0]}
          isAnimationActive={false}
        />
        {threshold != null && (
          <ReferenceLine
            x={threshold}
            stroke={CHART.reference}
            strokeDasharray="4 4"
            label={{
              value: thresholdLabel ? text(thresholdLabel) : undefined,
              position: 'top',
              fill: CHART.axis,
              fontSize: 11,
            }}
          />
        )}
      </BarChart>
    </Frame>
  )
}

/** Columns over time (one per day). */
export function ColumnChart({
  data,
  label,
  format,
  axisFormat = compact,
  height = 220,
}: {
  data: ChartDatum[]
  label: string
  format: (n: number) => string
  axisFormat?: (n: number) => string
  height?: number
}) {
  const { isRtl } = useLocale()
  return (
    <Frame label={label} height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="label"
          reversed={isRtl}
          tick={tick}
          tickFormatter={(v: string) => isolate(isRtl)(String(v))}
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
          width={44}
        />
        <Tooltip cursor={{ fill: CHART.cursor }} content={<TooltipBox format={format} />} />
        <Bar
          dataKey="value"
          fill={CHART.series}
          maxBarSize={24}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
      </BarChart>
    </Frame>
  )
}

/** A single trend line (price history). */
export function TrendLine({
  data,
  label,
  format,
  axisFormat = compact,
  height = 220,
}: {
  data: ChartDatum[]
  label: string
  format: (n: number) => string
  axisFormat?: (n: number) => string
  height?: number
}) {
  const { isRtl } = useLocale()
  return (
    <Frame label={label} height={height}>
      <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 12 }}>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="label"
          reversed={isRtl}
          tick={tick}
          tickFormatter={(v: string) => isolate(isRtl)(String(v))}
          axisLine={false}
          tickLine={false}
          interval="preserveStartEnd"
          minTickGap={16}
        />
        <YAxis
          orientation={isRtl ? 'right' : 'left'}
          tick={tick}
          tickFormatter={axisFormat}
          axisLine={false}
          tickLine={false}
          width={48}
          domain={['auto', 'auto']}
        />
        <Tooltip
          cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }}
          content={<TooltipBox format={format} />}
        />
        <Line
          type="stepAfter"
          dataKey="value"
          stroke={CHART.series}
          strokeWidth={2}
          dot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))', fill: CHART.series }}
          activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
          isAnimationActive={false}
        />
      </LineChart>
    </Frame>
  )
}
