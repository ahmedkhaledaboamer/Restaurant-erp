/**
 * Menu management is the single source of truth: the admin keeps extra fields in
 * `db.bo.itemAdmin` / `db.bo.categoryAdmin` and the shared modifier library, and publishes the
 * customer-facing `MenuItem` / `MenuCategory` the storefront and the POS/KDS read.
 */
import type { MenuCategory, MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import type {
  AdminMenuItem,
  ChannelPrices,
  ItemAdmin,
} from '@/features/menu-management/schemas/menu-admin.schema'
import { costMetrics, recipeCost, type CostContext } from '@/features/recipes/lib/costing'
import type { ItemCosting, RecipeLine } from '@/features/recipes/schemas/recipe.schema'
import { persist, type MockDb } from '../db'
import { costContext, recipeFor } from './stock'
import type { BackOfficeDb } from './types'

const DUBAI = 4 * 3_600_000

export const vatOf = (db: MockDb) => ({
  percent: db.profile.vatPercent,
  inclusive: db.profile.pricesIncludeVat,
})

export function defaultAdmin(item: MenuItem): ItemAdmin {
  const prices = (price: number, delivery: number): ChannelPrices => ({
    dineIn: price,
    takeaway: price,
    delivery,
    aggregator: delivery,
  })
  return {
    itemId: item.id,
    channelPrices: prices(item.price, item.deliveryPrice),
    sizePrices: Object.fromEntries(item.sizes.map((s) => [s.id, prices(s.price, s.deliveryPrice)])),
    barcode: '',
    branchIds: [],
    days: [0, 1, 2, 3, 4, 5, 6],
    soldOutUntil: null,
    modifierLinks: [],
    isVisible: true,
  }
}

export const adminOf = (bo: BackOfficeDb, item: MenuItem) =>
  (bo.itemAdmin[item.id] ??= defaultAdmin(item))

/** Rebuilds the customer-facing prices and modifier groups from the admin data. */
export function publishItem(bo: BackOfficeDb, item: MenuItem) {
  const admin = adminOf(bo, item)
  item.price = admin.channelPrices.dineIn
  item.deliveryPrice = admin.channelPrices.delivery
  for (const size of item.sizes) {
    const p = admin.sizePrices[size.id]
    if (p) {
      size.price = p.dineIn
      size.deliveryPrice = p.delivery
    }
  }
  if (item.sizes.length) {
    item.price = item.sizes[0]!.price
    item.deliveryPrice = item.sizes[0]!.deliveryPrice
  }
  item.modifierGroups = admin.modifierLinks.flatMap((link) => {
    const group = bo.modifierGroups.find((g) => g.id === link.groupId)
    if (!group) return []
    return [
      {
        id: group.key,
        nameEn: group.nameEn,
        nameAr: group.nameAr,
        min: link.min,
        max: Math.max(link.max, link.min, 1),
        options: group.options.map(({ ingredients: _ingredients, ...o }) => o),
      },
    ]
  })
}

/** Items whose "sold out until" has passed come back on sale. Returns true when one did. */
export function restoreSoldOut(db: MockDb, now = Date.now()) {
  let changed = false
  for (const admin of Object.values(db.bo.itemAdmin)) {
    if (!admin.soldOutUntil || Date.parse(admin.soldOutUntil) > now) continue
    const item = db.menu.items.find((i) => i.id === admin.itemId)
    if (item) item.isAvailable = true
    admin.soldOutUntil = null
    changed = true
  }
  return changed
}

const dubaiDow = (now: number) => new Date(now + DUBAI).getUTCDay()

/**
 * Whether an item is offered at all (hidden items, hidden categories, other branches and other
 * weekdays are left out). Sold-out items stay listed, greyed out, like the POS shows them.
 */
export function isListed(
  bo: BackOfficeDb,
  item: MenuItem,
  opts: { branchIds?: string[] | null; now?: number } = {},
) {
  const admin = bo.itemAdmin[item.id]
  const category = bo.categoryAdmin[item.categoryId]
  if (admin && !admin.isVisible) return false
  if (category && !category.isVisible) return false
  const branches = opts.branchIds
  if (branches?.length) {
    if (admin?.branchIds.length && !admin.branchIds.some((b) => branches.includes(b))) return false
    if (category?.branchIds.length && !category.branchIds.some((b) => branches.includes(b)))
      return false
  }
  if (admin && admin.days.length < 7 && !admin.days.includes(dubaiDow(opts.now ?? Date.now())))
    return false
  return true
}

/** The menu a channel sees (storefront: every branch; POS: the cashier's branches). */
export function listedMenu(
  db: MockDb,
  opts: { branchIds?: string[] | null; now?: number } = {},
): { categories: MenuCategory[]; items: MenuItem[] } {
  if (!db.bo) return { categories: db.menu.categories, items: db.menu.items }
  if (restoreSoldOut(db, opts.now)) persist()
  const items = db.menu.items.filter((i) => isListed(db.bo, i, opts))
  const categories = db.menu.categories.filter((c) => {
    const admin = db.bo.categoryAdmin[c.id]
    if (admin && !admin.isVisible) return false
    if (opts.branchIds?.length && admin?.branchIds.length)
      return admin.branchIds.some((b) => opts.branchIds!.includes(b))
    return true
  })
  return { categories, items }
}

/* ─── Costing ───────────────────────────────────────────────────────────── */

/** Stock used by the first option of every required modifier group (the default build). */
export function defaultModifierLines(bo: BackOfficeDb, itemId: string): RecipeLine[] {
  const links = bo.itemAdmin[itemId]?.modifierLinks ?? []
  return links
    .filter((l) => l.min >= 1)
    .flatMap((l) => {
      const option = bo.modifierGroups.find((g) => g.id === l.groupId)?.options[0]
      return (option?.ingredients ?? []).map((line) => ({ ...line, qty: line.qty * l.min }))
    })
}

/** Food cost of one portion: recipe + the default choice of each required modifier group. */
export function itemFoodCost(
  bo: BackOfficeDb,
  ctx: CostContext,
  itemId: string,
  sizeId: string | null,
) {
  const recipe = recipeFor(bo, itemId, sizeId)
  try {
    return recipeCost([...(recipe?.lines ?? []), ...defaultModifierLines(bo, itemId)], ctx).total
  } catch {
    return 0
  }
}

export function adminItemRow(db: MockDb, ctx: CostContext, item: MenuItem): AdminMenuItem {
  const bo = db.bo
  const sizeId = item.sizes[0]?.id ?? null
  const foodCost = itemFoodCost(bo, ctx, item.id, sizeId)
  const metrics = costMetrics(foodCost, item.price, vatOf(db))
  return {
    ...item,
    admin: adminOf(bo, item),
    foodCost,
    costPct: metrics.costPct,
    margin: metrics.margin,
    hasRecipe: Boolean(recipeFor(bo, item.id, sizeId)?.lines.length),
  }
}

export function adminItemRows(db: MockDb) {
  const ctx = costContext(db.bo)
  return db.menu.items.map((item) => adminItemRow(db, ctx, item))
}

/** One row per item (or per size) for the costing overview. */
export function costingRows(db: MockDb, ctx: CostContext = costContext(db.bo)): ItemCosting[] {
  const vat = vatOf(db)
  const rows: ItemCosting[] = []
  for (const item of db.menu.items) {
    const variants = item.sizes.length
      ? item.sizes.map((s) => ({ id: s.id, en: s.nameEn, ar: s.nameAr, price: s.price }))
      : [{ id: null, en: null, ar: null, price: item.price }]
    for (const v of variants) {
      const foodCost = itemFoodCost(db.bo, ctx, item.id, v.id)
      const metrics = costMetrics(foodCost, v.price, vat)
      rows.push({
        itemId: item.id,
        sizeId: v.id,
        nameEn: item.nameEn,
        nameAr: item.nameAr,
        sizeNameEn: v.en,
        sizeNameAr: v.ar,
        categoryId: item.categoryId,
        price: v.price,
        netPrice: metrics.netPrice,
        foodCost,
        costPct: metrics.costPct,
        margin: metrics.margin,
        hasRecipe: Boolean(recipeFor(db.bo, item.id, v.id)?.lines.length),
      })
    }
  }
  return rows
}
