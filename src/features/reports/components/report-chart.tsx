import { HBarChart } from '@/components/back-office/charts'
import {
  DonutChart,
  Heatmap,
  QuadrantScatter,
  SeriesChart,
  compactNumber,
} from '@/features/dashboard/components/analytics-charts'
import type { ChartSpec } from '../lib/registry'
import type { ReportFormatter } from './use-report-ctx'

const pad = (h: number) => String(h).padStart(2, '0')

/** Renders a report's chart description with the shared chart components. */
export function ReportChart({
  spec,
  label,
  x,
}: {
  spec: ChartSpec
  label: string
  x: ReportFormatter
}) {
  switch (spec.type) {
    case 'series':
      return (
        <SeriesChart
          label={label}
          data={spec.data}
          series={spec.series}
          legend={spec.legend ?? spec.series.length > 1}
          format={(n) => x.format(spec.format, n)}
          axisFormat={(n) => (spec.format === 'pct' ? `${compactNumber(n)}%` : compactNumber(n))}
          height={280}
        />
      )
    case 'donut': {
      const total = spec.data.reduce((s, d) => s + d.value, 0)
      return (
        <DonutChart
          label={label}
          data={spec.data}
          format={(n) => x.format(spec.format, n)}
          share={(n) => x.f.pct(n, 0)}
          center={{
            value: spec.format === 'money' ? x.f.currencyCompact(total) : x.f.num(total, 0),
            caption: x.t('rep.total'),
          }}
        />
      )
    }
    case 'hbar':
      return <HBarChart label={label} data={spec.data} format={(n) => x.format(spec.format, n)} />
    case 'heatmap':
      return (
        <Heatmap
          label={label}
          rows={spec.rows}
          hours={spec.hours}
          hourLabel={pad}
          format={(n) => x.format(spec.format, n)}
        />
      )
    case 'quadrant':
      return (
        <QuadrantScatter
          label={label}
          points={spec.points}
          xThreshold={spec.xThreshold}
          yThreshold={spec.yThreshold}
          xLabel={x.t('rep.col.mixPct')}
          yLabel={x.t('rep.col.unitMargin')}
          formatX={(n) => x.f.pct(n)}
          formatY={(n) => x.f.money(n)}
          groupLabel={(g) => x.t(`rep.menuClass.${g}`)}
          quadrantLabels={[
            x.t('rep.menuClass.puzzle'),
            x.t('rep.menuClass.star'),
            x.t('rep.menuClass.dog'),
            x.t('rep.menuClass.plowhorse'),
          ]}
        />
      )
  }
}
