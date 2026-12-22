import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { costPerDisplayUnit, displayQty } from '@/features/inventory/lib/units'
import type { StockUnit } from '@/features/inventory/schemas/inventory.schema'
import { useLocale } from '@/hooks/use-locale'
import { formatNumber, formatPercent } from '@/lib/format'

/** Formatting shared by the back-office screens: quantities with units, AED and cost %. */
export function useBoFormat() {
  const { t } = useTranslation()
  const locale = useLocale()

  return useMemo(() => {
    const unit = (u: string) => t(`bo.units.${u}`, { defaultValue: u })
    const num = (n: number, digits = 2) => formatNumber(n, { maximumFractionDigits: digits })
    const qty = (n: number, u: string, digits?: number) =>
      `${num(n, digits ?? (u === 'g' || u === 'ml' ? 0 : 2))} ${unit(u)}`
    return {
      ...locale,
      unit,
      num,
      qty,
      /** 2 500 g → "2.5 kg" */
      stockQty: (n: number, stockUnit: StockUnit) => {
        const d = displayQty(n, stockUnit)
        return qty(d.qty, d.unit, d.unit === 'kg' || d.unit === 'l' ? 3 : undefined)
      },
      money: locale.currency,
      pct: (n: number | null | undefined, digits = 1) =>
        n == null ? '—' : formatPercent(n, digits),
      /** AED per stock unit → "AED 42.00 / kg" */
      unitCost: (costPerStockUnit: number, stockUnit: StockUnit) => {
        const c = costPerDisplayUnit(costPerStockUnit, stockUnit)
        return `${locale.currency(c.cost)} / ${unit(c.unit)}`
      },
      signed: (n: number, digits = 2) =>
        `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n), digits)}`,
    }
  }, [t, locale])
}

export type BoFormat = ReturnType<typeof useBoFormat>
