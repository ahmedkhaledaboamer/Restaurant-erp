/** Read models for inventory, purchasing and suppliers, plus the background syncs. */
import type {
  PricePoint,
  RecipeUsage,
  StockAlert,
  StockMovement,
  StockRow,
  StockSummary,
  UsageReport,
  UsageRow,
} from '@/features/inventory/schemas/inventory.schema'
import { stockStatus, suggestedOrderQty, usageVariance } from '@/features/inventory/lib/stock-math'
import { convertQty, roundQty } from '@/features/inventory/lib/units'
import { priceChangePct } from '@/features/purchasing/lib/po-totals'
import type {
  InvoiceStatus,
  PurchaseOrder,
  PurchaseOrderRow,
  ReorderSuggestion,
  SupplierInvoice,
  SupplierInvoiceRow,
} from '@/features/purchasing/schemas/purchasing.schema'
import { explodeRecipe } from '@/features/recipes/lib/costing'
import type { RecipeLine } from '@/features/recipes/schemas/recipe.schema'
import type { SupplierRow } from '@/features/suppliers/schemas/supplier.schema'
import type { AppNotification } from '@/features/notifications/schemas/notification.schema'
import type { MockDb } from '../db'
import {
  addDays,
  addMovement,
  consumesStock,
  costContext,
  DAY,
  dayStart,
  dubaiDate,
  issuePriority,
  issueStock,
  orderItemLines,
  round2,
  stockMap,
} from './stock'
import type { BackOfficeDb, MovementRec } from './types'

export const userName = (db: MockDb, id: string | null) =>
  id ? (db.users.find((u) => u.id === id)?.name ?? '—') : ''

export function expandMovement(db: MockDb, rec: MovementRec): StockMovement {
  const [
    id,
    type,
    ingredientId,
    storeId,
    qty,
    unitCost,
    refKind,
    refId,
    refLabel,
    reason,
    userId,
    at,
  ] = rec
  return {
    id,
    type,
    ingredientId,
    storeId,
    qty,
    unitCost,
    value: round2(qty * unitCost),
    reference: refKind ? { kind: refKind, id: refId ?? '', label: refLabel ?? '' } : null,
    reason,
    userId,
    userName: userName(db, userId),
    createdAt: new Date(at).toISOString(),
  }
}

/* ─── Stock ─────────────────────────────────────────────────────────────── */

/** Average daily usage (sales + waste) over the last `days` days, in stock units. */
export function dailyUsage(bo: BackOfficeDb, now: number, days = 28) {
  const since = now - days * DAY
  const usage = new Map<string, number>()
  for (let i = bo.movements.length - 1; i >= 0; i--) {
    const m = bo.movements[i]!
    if (m[11] < since) break
    if (m[1] === 'sale' || m[1] === 'waste') usage.set(m[2], (usage.get(m[2]) ?? 0) - m[4])
  }
  for (const [k, v] of usage) usage.set(k, v / days)
  return usage
}

/**
 * Stock that will expire before it is used: batches expiring within the warning window are
 * consumed FIFO at the current usage rate; whatever is left on its expiry date is at risk.
 */
export function expiryRisk(
  bo: BackOfficeDb,
  ingredientId: string,
  storeIds: string[] | null,
  usePerDay: number,
  today: string,
  warningDays: number,
) {
  const limit = addDays(today, warningDays)
  const batches = bo.batches
    .filter(
      (b) =>
        b.ingredientId === ingredientId &&
        b.qty > 0 &&
        b.expiryDate !== null &&
        (!storeIds || storeIds.includes(b.storeId)),
    )
    .sort((a, b) => a.expiryDate!.localeCompare(b.expiryDate!))
  let cumulative = 0
  let risk = 0
  let date: string | null = null
  for (const b of batches) {
    cumulative += b.qty
    if (b.expiryDate! > limit) break
    const days = Math.max(0, (dayStart(b.expiryDate!) - dayStart(today)) / DAY)
    const left = cumulative - usePerDay * days
    if (left > risk) {
      risk = left
      date ??= b.expiryDate
    }
  }
  return {
    qty: roundQty(Math.max(risk, 0), 2),
    date,
    nearest: batches[0]?.expiryDate ?? null,
  }
}

export function stockRows(db: MockDb, opts: { storeIds?: string[] | null; now?: number } = {}) {
  const bo = db.bo
  const now = opts.now ?? Date.now()
  const today = dubaiDate(now)
  const storeIds = opts.storeIds?.length ? opts.storeIds : null
  const stock = stockMap(bo)
  const usage = dailyUsage(bo, now)
  const suppliers = new Map(bo.suppliers.map((s) => [s.id, s]))
  return bo.ingredients.map((ing): StockRow => {
    const all = stock.get(ing.id) ?? {}
    const byStore = Object.fromEntries(
      Object.entries(all).filter(([id]) => !storeIds || storeIds.includes(id)),
    )
    const onHand = roundQty(Object.values(byStore).reduce((s, q) => s + q, 0))
    const risk = expiryRisk(
      bo,
      ing.id,
      storeIds,
      usage.get(ing.id) ?? 0,
      today,
      bo.settings.expiryWarningDays,
    )
    const supplier = ing.defaultSupplierId ? suppliers.get(ing.defaultSupplierId) : undefined
    return {
      ...ing,
      onHand,
      byStore,
      value: round2(Math.max(onHand, 0) * ing.avgCost),
      status: stockStatus(onHand, ing.minStock, risk.qty > 0),
      nearestExpiry: risk.nearest,
      expiringQty: risk.qty,
      dailyUsage: roundQty(usage.get(ing.id) ?? 0, 2),
      supplierNameEn: supplier?.nameEn ?? null,
      supplierNameAr: supplier?.nameAr ?? null,
    }
  })
}

export function stockSummary(rows: StockRow[]): StockSummary {
  return {
    totalValue: round2(rows.reduce((s, r) => s + r.value, 0)),
    lowCount: rows.filter((r) => r.status === 'low').length,
    outCount: rows.filter((r) => r.status === 'out').length,
    expiringCount: rows.filter((r) => r.expiringQty > 0).length,
    ingredientsCount: rows.length,
  }
}

export function priceHistory(bo: BackOfficeDb, ingredientId: string): PricePoint[] {
  const points: PricePoint[] = []
  for (const grn of bo.receipts)
    for (const line of grn.lines)
      if (line.ingredientId === ingredientId)
        points.push({
          date: grn.receivedAt,
          price: line.unitPrice,
          supplierId: grn.supplierId,
          reference: grn.number,
        })
  return points.sort((a, b) => a.date.localeCompare(b.date))
}

/** Menu items, sub-recipes and modifier options that use an ingredient directly. */
export function recipeUsage(db: MockDb, ingredientId: string): RecipeUsage[] {
  const bo = db.bo
  const ing = bo.ingredients.find((i) => i.id === ingredientId)
  if (!ing) return []
  const qtyIn = (lines: RecipeLine[]) =>
    lines
      .filter((l) => l.kind === 'ingredient' && l.refId === ingredientId)
      .reduce((s, l) => {
        try {
          return s + convertQty(l.qty, l.unit, ing.baseUnit)
        } catch {
          return s
        }
      }, 0)
  const out: RecipeUsage[] = []
  for (const recipe of bo.recipes) {
    const qty = qtyIn(recipe.lines)
    if (!qty) continue
    const item = db.menu.items.find((i) => i.id === recipe.itemId)
    if (!item) continue
    const size = item.sizes.find((s) => s.id === recipe.sizeId)
    out.push({
      kind: 'item',
      id: item.id,
      nameEn: size ? `${item.nameEn} · ${size.nameEn}` : item.nameEn,
      nameAr: size ? `${item.nameAr} · ${size.nameAr}` : item.nameAr,
      qty: roundQty(qty, 2),
    })
  }
  for (const prep of bo.preps) {
    const qty = qtyIn(prep.lines)
    if (qty) out.push({ kind: 'prep', id: prep.id, nameEn: prep.nameEn, nameAr: prep.nameAr, qty })
  }
  for (const group of bo.modifierGroups)
    for (const option of group.options) {
      const qty = qtyIn(option.ingredients)
      if (qty)
        out.push({
          kind: 'modifier',
          id: group.id,
          nameEn: `${group.nameEn}: ${option.nameEn}`,
          nameAr: `${group.nameAr}: ${option.nameAr}`,
          qty,
        })
    }
  return out
}

/* ─── Purchasing ────────────────────────────────────────────────────────── */

const supplierNames = (db: MockDb, id: string) => {
  const s = db.bo.suppliers.find((x) => x.id === id)
  return { supplierNameEn: s?.nameEn ?? '—', supplierNameAr: s?.nameAr ?? '—' }
}

export const poRow = (db: MockDb, po: PurchaseOrder): PurchaseOrderRow => ({
  ...po,
  ...supplierNames(db, po.supplierId),
  linesCount: po.lines.length,
})

export function invoiceStatus(inv: SupplierInvoice, today: string): InvoiceStatus {
  const balance = round2(inv.total - inv.paid)
  if (balance <= 0.004) return 'paid'
  if (inv.dueDate < today) return 'overdue'
  return inv.paid > 0 ? 'partiallyPaid' : 'unpaid'
}

export const invoiceRow = (
  db: MockDb,
  inv: SupplierInvoice,
  today: string,
): SupplierInvoiceRow => ({
  ...inv,
  status: invoiceStatus(inv, today),
  balance: round2(inv.total - inv.paid),
  ...supplierNames(db, inv.supplierId),
})

export function supplierRows(db: MockDb, now = Date.now()): SupplierRow[] {
  const bo = db.bo
  const today = dubaiDate(now)
  return bo.suppliers.map((s) => {
    const invoices = bo.invoices.filter((i) => i.supplierId === s.id)
    const paid = bo.payments.filter((p) => p.supplierId === s.id).reduce((t, p) => t + p.amount, 0)
    const returned = bo.returns
      .filter((r) => r.supplierId === s.id)
      .reduce((t, r) => t + r.total, 0)
    const invoiced = invoices.reduce((t, i) => t + i.total, 0)
    const orders = bo.purchaseOrders.filter(
      (p) => p.supplierId === s.id && p.status !== 'draft' && p.status !== 'cancelled',
    )
    return {
      ...s,
      balance: round2(s.openingBalance + invoiced - paid - returned),
      overdue: round2(
        invoices
          .filter((i) => invoiceStatus(i, today) === 'overdue')
          .reduce((t, i) => t + i.total - i.paid, 0),
      ),
      lastOrderAt: orders.reduce<string | null>(
        (latest, p) => (!latest || p.orderDate > latest ? p.orderDate : latest),
        null,
      ),
      ordersCount: orders.length,
    }
  })
}

/** Stock units still to arrive on open purchase orders. */
export function onOrder(bo: BackOfficeDb) {
  const map = new Map<string, number>()
  for (const po of bo.purchaseOrders) {
    if (!['pendingApproval', 'sent', 'partiallyReceived'].includes(po.status)) continue
    for (const l of po.lines) {
      const open = Math.max(0, l.qty - l.receivedQty) * l.factor
      if (open) map.set(l.ingredientId, (map.get(l.ingredientId) ?? 0) + open)
    }
  }
  return map
}

export function reorderSuggestions(db: MockDb): ReorderSuggestion[] {
  const bo = db.bo
  const rows = stockRows(db)
  const incoming = onOrder(bo)
  const out: ReorderSuggestion[] = []
  for (const row of rows) {
    if (!row.isActive) continue
    const pending = incoming.get(row.id) ?? 0
    const qty = suggestedOrderQty(
      row.onHand,
      pending,
      row.minStock,
      row.reorderQty,
      row.purchaseFactor,
    )
    if (qty <= 0) continue
    out.push({
      ingredientId: row.id,
      nameEn: row.nameEn,
      nameAr: row.nameAr,
      sku: row.sku,
      baseUnit: row.baseUnit,
      onHand: row.onHand,
      minStock: row.minStock,
      onOrder: pending,
      purchaseUnit: row.purchaseUnit,
      factor: row.purchaseFactor,
      suggestedQty: qty,
      lastPrice: row.lastPrice,
      supplierId: row.defaultSupplierId,
      supplierNameEn: row.supplierNameEn,
      supplierNameAr: row.supplierNameAr,
    })
  }
  return out
}

/* ─── Theoretical vs actual ─────────────────────────────────────────────── */

export function usageReport(db: MockDb, fromCountId?: string, toCountId?: string): UsageReport {
  const bo = db.bo
  const counts = bo.counts
    .filter((c) => c.status === 'approved' && c.type === 'full' && c.submittedAt)
    .sort((a, b) => a.submittedAt!.localeCompare(b.submittedAt!))
  const closing = counts.find((c) => c.id === toCountId) ?? counts.at(-1) ?? null
  const opening =
    counts.find((c) => c.id === fromCountId) ??
    [...counts].reverse().find((c) => closing && c.submittedAt! < closing.submittedAt!) ??
    null
  const empty: UsageReport = {
    from: opening?.submittedAt ?? '',
    to: closing?.submittedAt ?? '',
    openingCount: null,
    closingCount: null,
    rows: [],
    totals: { theoreticalValue: 0, actualValue: 0, varianceValue: 0 },
  }
  if (!opening || !closing || opening.submittedAt! >= closing.submittedAt!) return empty
  const fromMs = Date.parse(opening.submittedAt!)
  const toMs = Date.parse(closing.submittedAt!)
  const counted = (lines: typeof opening.lines) => {
    const map = new Map<string, number>()
    for (const l of lines)
      map.set(l.ingredientId, (map.get(l.ingredientId) ?? 0) + (l.countedQty ?? l.systemQty))
    return map
  }
  const open = counted(opening.lines)
  const close = counted(closing.lines)
  type Flow = {
    purchases: number
    tin: number
    tout: number
    returns: number
    waste: number
    sale: number
  }
  const flows = new Map<string, Flow>()
  for (const m of bo.movements) {
    if (m[11] <= fromMs || m[11] > toMs) continue
    let f = flows.get(m[2])
    if (!f) flows.set(m[2], (f = { purchases: 0, tin: 0, tout: 0, returns: 0, waste: 0, sale: 0 }))
    if (m[1] === 'purchase') f.purchases += m[4]
    else if (m[1] === 'transfer_in') f.tin += m[4]
    else if (m[1] === 'transfer_out') f.tout -= m[4]
    else if (m[1] === 'return_to_supplier') f.returns -= m[4]
    else if (m[1] === 'waste') f.waste -= m[4]
    else if (m[1] === 'sale') f.sale -= m[4]
  }
  const rows: UsageRow[] = []
  for (const ing of bo.ingredients) {
    if (!open.has(ing.id) || !close.has(ing.id)) continue
    const f = flows.get(ing.id) ?? { purchases: 0, tin: 0, tout: 0, returns: 0, waste: 0, sale: 0 }
    const result = usageVariance({
      opening: open.get(ing.id)!,
      purchases: f.purchases,
      transfersIn: f.tin,
      transfersOut: f.tout,
      returns: f.returns,
      closing: close.get(ing.id)!,
      waste: f.waste,
      theoretical: f.sale,
    })
    if (!result.actual && !result.expected) continue
    rows.push({
      ingredientId: ing.id,
      nameEn: ing.nameEn,
      nameAr: ing.nameAr,
      baseUnit: ing.baseUnit,
      opening: roundQty(open.get(ing.id)!, 2),
      purchases: roundQty(f.purchases, 2),
      transfersIn: roundQty(f.tin, 2),
      transfersOut: roundQty(f.tout, 2),
      returns: roundQty(f.returns, 2),
      closing: roundQty(close.get(ing.id)!, 2),
      waste: roundQty(f.waste, 2),
      theoretical: roundQty(f.sale, 2),
      actual: roundQty(result.actual, 2),
      variance: roundQty(result.variance, 2),
      varianceValue: round2(result.variance * ing.avgCost),
      variancePct: result.variancePct,
    })
  }
  const value = (pick: (r: UsageRow) => number) =>
    round2(
      rows.reduce(
        (s, r) => s + pick(r) * (bo.ingredients.find((i) => i.id === r.ingredientId)?.avgCost ?? 0),
        0,
      ),
    )
  return {
    from: opening.submittedAt!,
    to: closing.submittedAt!,
    openingCount: { id: opening.id, number: opening.number, date: opening.submittedAt! },
    closingCount: { id: closing.id, number: closing.number, date: closing.submittedAt! },
    rows: rows.sort((a, b) => Math.abs(b.varianceValue) - Math.abs(a.varianceValue)),
    totals: {
      theoreticalValue: value((r) => r.theoretical + r.waste),
      actualValue: value((r) => r.actual),
      varianceValue: value((r) => r.variance),
    },
  }
}

/* ─── POS sales → stock ─────────────────────────────────────────────────── */

/**
 * Deducts stock for order items that reached the kitchen since the last sync (POS, waiter,
 * QR, web and aggregator orders all live in `db.orders`). One sale movement per ingredient,
 * store and day. Returns true when something changed.
 */
export function syncSales(db: MockDb) {
  const bo = db.bo
  const branches = new Set(bo.stores.map((s) => s.branchId))
  const ctx = costContext(bo)
  const keyIndex = new Map(bo.sales.keys.map((k, i) => [k, i]))
  const open = new Map<string, MovementRec>()
  let changed = false
  for (const order of db.orders) {
    if (!branches.has(order.branchId)) continue
    for (const line of order.items) {
      if (bo.synced[line.id] || !consumesStock(order, line)) continue
      bo.synced[line.id] = 1
      changed = true
      const at = Date.parse(line.sentAt!)
      const date = dubaiDate(at)
      const key = line.sizeId ? `${line.itemId}:${line.sizeId}` : line.itemId
      let index = keyIndex.get(key)
      if (index === undefined) {
        index = bo.sales.keys.push(key) - 1
        keyIndex.set(key, index)
      }
      const day = (bo.sales.days[date] ??= [])
      day[index] = (day[index] ?? 0) + line.quantity
      let usage: Map<string, number>
      try {
        usage = explodeRecipe(orderItemLines(bo, line), ctx, line.quantity)
      } catch {
        continue
      }
      for (const [ingredientId, qty] of usage) {
        const ing = bo.ingredients.find((i) => i.id === ingredientId)
        if (!ing) continue
        const allocations = issueStock(
          bo,
          {
            ingredientId,
            qty,
            storeIds: issuePriority(bo, ing, order.branchId),
            type: 'sale',
          },
          { at, userId: null, ref: null, record: false },
        )
        for (const a of allocations) {
          const k = `${date}|${ingredientId}|${a.storeId}`
          let rec = open.get(k)
          if (!rec) {
            rec = bo.movements.findLast(
              (m) =>
                m[1] === 'sale' &&
                m[7] === `D-${date}` &&
                m[2] === ingredientId &&
                m[3] === a.storeId,
            )
            if (rec) open.set(k, rec)
          }
          if (rec) rec[4] = roundQty(rec[4] - a.qty, 3)
          else {
            addMovement(bo, 'sale', ingredientId, a.storeId, -a.qty, ing.avgCost, {
              at: Math.max(at, dayStart(date)),
              userId: null,
              ref: { kind: 'sales', id: `D-${date}`, label: `${date}|${date}` },
            })
            open.set(k, bo.movements.at(-1)!)
          }
        }
      }
    }
  }
  return changed
}

/* ─── Alerts ────────────────────────────────────────────────────────────── */

export function computeAlerts(db: MockDb, now = Date.now()): StockAlert[] {
  const bo = db.bo
  const today = dubaiDate(now)
  const read = new Set(bo.alertsRead)
  const alerts: StockAlert[] = []
  const lastMove = new Map<string, number>()
  for (const m of bo.movements) lastMove.set(m[2], m[11])
  const rows = stockRows(db, { now })
  for (const row of rows) {
    const names = { nameEn: row.nameEn, nameAr: row.nameAr, unit: row.baseUnit }
    const when = new Date(lastMove.get(row.id) ?? now).toISOString()
    if (row.status === 'out' || row.status === 'low') {
      const kind = row.status === 'out' ? 'outOfStock' : 'lowStock'
      alerts.push({
        id: `${kind}:${row.id}`,
        kind,
        severity: kind === 'outOfStock' ? 'critical' : 'warning',
        params: { ...names, onHand: row.onHand, minStock: row.minStock },
        link: { to: 'ingredient', id: row.id },
        createdAt: when,
        read: false,
      })
    }
    if (row.expiringQty > 0) {
      alerts.push({
        id: `expiring:${row.id}:${row.nearestExpiry}`,
        kind: 'expiring',
        severity: row.nearestExpiry! <= addDays(today, 1) ? 'critical' : 'warning',
        params: { ...names, qty: row.expiringQty, date: row.nearestExpiry ?? '' },
        link: { to: 'ingredient', id: row.id },
        createdAt: when,
        read: false,
      })
    }
  }
  // Price rises on receipts of the last 14 days, against the receipt before
  const since = new Date(now - 14 * DAY).toISOString()
  const previous = new Map<string, number>()
  for (const grn of bo.receipts) {
    for (const line of grn.lines) {
      const before = previous.get(line.ingredientId)
      previous.set(line.ingredientId, line.unitPrice)
      if (grn.receivedAt < since || before === undefined) continue
      const pct = priceChangePct(before, line.unitPrice)
      if (pct === null || pct <= bo.settings.priceIncreaseAlertPct) continue
      const ing = bo.ingredients.find((i) => i.id === line.ingredientId)
      alerts.push({
        id: `priceIncrease:${grn.id}:${line.ingredientId}`,
        kind: 'priceIncrease',
        severity: pct >= bo.settings.priceIncreaseAlertPct * 2 ? 'critical' : 'warning',
        params: {
          nameEn: ing?.nameEn ?? line.ingredientId,
          nameAr: ing?.nameAr ?? line.ingredientId,
          pct,
          before,
          after: line.unitPrice,
          unit: line.purchaseUnit,
          grn: grn.number,
        },
        link: { to: 'ingredient', id: line.ingredientId },
        createdAt: grn.receivedAt,
        read: false,
      })
    }
  }
  for (const inv of bo.invoices) {
    if (invoiceStatus(inv, today) !== 'overdue') continue
    const supplier = bo.suppliers.find((s) => s.id === inv.supplierId)
    alerts.push({
      id: `invoiceOverdue:${inv.id}`,
      kind: 'invoiceOverdue',
      severity: 'critical',
      params: {
        nameEn: supplier?.nameEn ?? '—',
        nameAr: supplier?.nameAr ?? '—',
        number: inv.number,
        amount: round2(inv.total - inv.paid),
        days: Math.round((dayStart(today) - dayStart(inv.dueDate)) / DAY),
      },
      link: { to: 'supplier', id: inv.supplierId },
      createdAt: new Date(dayStart(inv.dueDate) + DAY).toISOString(),
      read: false,
    })
  }
  for (const a of alerts) a.read = read.has(a.id)
  return alerts.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

const NOTIFY: Record<string, AppNotification['kind']> = {
  lowStock: 'lowStock',
  outOfStock: 'outOfStock',
  expiring: 'expiringStock',
  priceIncrease: 'priceIncrease',
  invoiceOverdue: 'invoiceOverdue',
}

/**
 * Mirrors the unread alerts into the top-bar notifications: one entry per kind with the count,
 * flagged unread again when the count grows.
 */
export function syncAlertNotifications(db: MockDb, now = Date.now()) {
  const counts = new Map<string, { count: number; amount: number }>()
  for (const a of computeAlerts(db, now)) {
    if (a.read) continue
    const c = counts.get(a.kind) ?? { count: 0, amount: 0 }
    c.count++
    if (typeof a.params.amount === 'number') c.amount = round2(c.amount + a.params.amount)
    counts.set(a.kind, c)
  }
  let changed = false
  // The Phase 1 demo "low stock" entry is replaced by the real one
  const before = db.notifications.length
  db.notifications = db.notifications.filter(
    (n) => n.kind !== 'lowStock' || n.id.startsWith('ntf_bo_'),
  )
  if (db.notifications.length !== before) changed = true
  for (const [alertKind, kind] of Object.entries(NOTIFY)) {
    const id = `ntf_bo_${alertKind}`
    const c = counts.get(alertKind)
    const existing = db.notifications.find((n) => n.id === id)
    if (!c) {
      if (existing) {
        db.notifications = db.notifications.filter((n) => n.id !== id)
        changed = true
      }
      continue
    }
    const params = {
      count: c.count,
      ...(alertKind === 'invoiceOverdue' ? { amount: c.amount } : {}),
    }
    const link = `/inventory/alerts?kind=${alertKind}`
    if (!existing) {
      db.notifications.unshift({
        id,
        kind,
        params,
        createdAt: new Date(now).toISOString(),
        read: false,
        link,
      })
      changed = true
    } else if (existing.params.count !== c.count || existing.params.amount !== params.amount) {
      if (c.count > Number(existing.params.count)) {
        existing.read = false
        existing.createdAt = new Date(now).toISOString()
      }
      existing.params = params
      changed = true
    }
  }
  if (changed) db.notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return changed
}
