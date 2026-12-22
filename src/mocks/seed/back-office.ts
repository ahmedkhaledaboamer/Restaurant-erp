/**
 * Seeds the back office with three months of believable history: sales consumption (real POS
 * orders where the order history has them, older days from each item's popularity), deliveries
 * on each supplier's weekdays with POs, receipts, invoices and payments, transfers, waste,
 * adjustments, returns and stock counts whose variances come from simulated shrinkage.
 * Everything runs through the stock engine the mock API uses, so balances, batches and
 * average costs always agree.
 */
import type { AuditLog } from '@/features/audit-log/schemas/audit.schema'
import type { MenuCategory, MenuItem } from '@/features/customer-menu/schemas/menu.schema'
import type {
  Ingredient,
  StockTransfer,
  Store,
} from '@/features/inventory/schemas/inventory.schema'
import { roundQty } from '@/features/inventory/lib/units'
import type {
  CategoryAdmin,
  ChannelPrices,
  Deal,
  ItemAdmin,
  ModifierGroupDef,
} from '@/features/menu-management/schemas/menu-admin.schema'
import type { Order } from '@/features/orders/schemas/order.schema'
import { poTotals } from '@/features/purchasing/lib/po-totals'
import type {
  GoodsReceipt,
  PoLine,
  PurchaseOrder,
  SupplierInvoice,
  SupplierPayment,
  SupplierReturn,
} from '@/features/purchasing/schemas/purchasing.schema'
import { explodeRecipe } from '@/features/recipes/lib/costing'
import type { ItemRecipe, PrepItem, RecipeLine } from '@/features/recipes/schemas/recipe.schema'
import type { Branch } from '@/features/settings/schemas/settings.schema'
import type { CountLine, StockCount } from '@/features/stock-count/schemas/count.schema'
import { TERM_DAYS, type Supplier } from '@/features/suppliers/schemas/supplier.schema'
import type { WasteEntry, WasteReason } from '@/features/waste/schemas/waste.schema'
import {
  addDays,
  addMovement,
  adjustStock,
  consumesStock,
  costContext,
  DAY,
  dayStart,
  dubaiDate,
  homeStore,
  issuePriority,
  issueStock,
  nextId,
  nextNumber,
  onHand,
  orderItemLines,
  portionUsage,
  receiveStock,
  round2,
  transferStock,
  type MoveMeta,
} from '../back-office/stock'
import type { BackOfficeDb } from '../back-office/types'
import type { UserRecord } from '../db'
import {
  COMBO_DEFS,
  GROUP_LIBRARY_IDS,
  INGREDIENT_ROWS,
  OPTION_LINES,
  PREP_DEFS,
  RECIPE_DEFS,
  SIZE_SCALE,
  SUPPLIER_DEFS,
  type LineDef,
} from './back-office-data'

const HISTORY_DAYS = 92
/** Before this many days ago each supplier delivers once a week (keeps the seed compact). */
const DETAIL_DAYS = 14
const FORCE_OUT = ['hammour-fillet', 'mango']
const FORCE_LOW = ['parmesan', 'basil', 'lemon', 'oat-milk', 'brioche-bun', 'tahini', 'fries']
const PRICE_JUMPS: Record<string, number> = {
  avocado: 0.16,
  'salmon-fillet': 0.13,
  'beef-ribeye': 0.12,
  lime: 0.18,
  'coffee-beans': 0.14,
}
/** Share of what is used that also disappears unrecorded (over-portioning, spillage, theft) */
const SHRINK: Record<string, number> = {
  'beef-ribeye': 0.09,
  'salmon-fillet': 0.07,
  avocado: 0.1,
  cheddar: 0.06,
  'coffee-beans': 0.08,
  'chicken-breast': 0.05,
  'whipping-cream': 0.06,
}
const OVERDUE_SUPPLIERS = ['sup_oils', 'sup_bev']
const SKU_PREFIX: Record<Ingredient['category'], string> = {
  meat: 'MT',
  poultry: 'PL',
  seafood: 'SF',
  dairy: 'DY',
  produce: 'PR',
  fruit: 'FR',
  herbs: 'HB',
  bakery: 'BK',
  dryGoods: 'DG',
  oilsSauces: 'OS',
  spices: 'SP',
  beverages: 'BV',
  frozen: 'FZ',
  packaging: 'PK',
}
const DOW_FACTOR = [1, 0.85, 0.88, 0.92, 1.1, 1.25, 1.2]

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface BackOfficeSeedInput {
  now: number
  branches: Branch[]
  categories: MenuCategory[]
  items: MenuItem[]
  users: UserRecord[]
  orders: Order[]
}

export function createBackOffice(input: BackOfficeSeedInput): {
  bo: BackOfficeDb
  audit: AuditLog[]
} {
  const rng = mulberry32(20251221)
  const rand = (min: number, max: number) => min + rng() * (max - min)
  const chance = (p: number) => rng() < p
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)]!

  const { now, items } = input
  const itemById = new Map(items.map((i) => [i.id, i]))
  const today = dubaiDate(now)
  const branch = input.branches.find((b) => b.status === 'active') ?? input.branches[0]!
  const at = (offset: number, hh: number, mm = 0) =>
    dayStart(addDays(today, offset)) + (hh * 60 + mm) * 60_000
  const iso = (ms: number) => new Date(ms).toISOString()
  const dowOf = (offset: number) =>
    new Date(dayStart(addDays(today, offset)) + 12 * 3_600_000).getUTCDay()
  const userOf = (role: string) =>
    input.users.find((u) => u.id === `usr_${role}`) ?? input.users[0]!
  const storekeeper = userOf('storekeeper')
  const manager = userOf('manager')
  const chef = userOf('kitchen')
  const accountant = userOf('accountant')
  const start = at(-HISTORY_DAYS - 1, 7)

  const audit: AuditLog[] = []
  const log = (
    ms: number,
    actor: UserRecord,
    action: AuditLog['action'],
    module: AuditLog['module'],
    record: AuditLog['record'],
    changes: AuditLog['changes'] = [],
  ) =>
    audit.push({
      id: `log_bo${audit.length.toString(36)}`,
      createdAt: iso(ms),
      actor: { id: actor.id, name: actor.name, avatarUrl: actor.avatarUrl },
      action,
      module,
      record,
      ip: `94.200.18.${40 + (actor.id.length % 9)}`,
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      branchId: branch.id,
      changes,
    })

  const bo: BackOfficeDb = {
    settings: {
      costThresholdPct: 35,
      targetCostPct: 30,
      poApprovalThreshold: 5000,
      priceIncreaseAlertPct: 10,
      expiryWarningDays: 7,
    },
    stores: [],
    ingredients: [],
    batches: [],
    movements: [],
    preps: [],
    recipes: [],
    modifierGroups: [],
    itemAdmin: {},
    categoryAdmin: {},
    deals: [],
    suppliers: [],
    purchaseOrders: [],
    receipts: [],
    invoices: [],
    payments: [],
    returns: [],
    transfers: [],
    counts: [],
    waste: [],
    sales: { keys: [], days: {} },
    synced: {},
    alertsRead: [],
    seq: {},
  }

  /* ─── Stores & suppliers ───────────────────────────────────────────── */

  const STORE_DEFS: [Store['kind'], string, string][] = [
    ['main', 'Main store', 'المخزن الرئيسي'],
    ['kitchen', 'Kitchen', 'المطبخ'],
    ['bar', 'Bar', 'البار'],
    ['freezer', 'Freezer', 'الفريزر'],
  ]
  bo.stores = STORE_DEFS.map(([kind, nameEn, nameAr]) => ({
    id: `st_${kind}`,
    branchId: branch.id,
    nameEn,
    nameAr,
    kind,
    isActive: true,
  }))
  const storeId = (kind: Store['kind']) => `st_${kind}`
  const ALL_STORES = bo.stores.map((s) => s.id)

  bo.suppliers = SUPPLIER_DEFS.map((s, i): Supplier => ({
    id: `sup_${s.key}`,
    nameEn: s.en,
    nameAr: s.ar,
    contactName: s.contact,
    phone: s.phone,
    email: s.email,
    trn: s.trn,
    address: s.address,
    categories: s.categories,
    paymentTerms: s.terms,
    rating: s.rating,
    openingBalance: 0,
    isActive: true,
    createdAt: iso(now - (420 - i * 9) * DAY),
  }))
  const supplierDays = new Map(SUPPLIER_DEFS.map((s) => [`sup_${s.key}`, s.days]))

  /* ─── Ingredients & prices ─────────────────────────────────────────── */

  const skuCounters: Record<string, number> = {}
  /** Piecewise-constant price per purchase unit: [fromOffset, price][] */
  const priceSteps = new Map<string, [number, number][]>()
  for (const row of INGREDIENT_ROWS) {
    const [id, en, ar, category, baseUnit, purchaseUnit, factor, price, supplier, shelf, storage] =
      row
    skuCounters[category] = (skuCounters[category] ?? 0) + 1
    const startFactor = rand(0.92, 0.98)
    const steps: [number, number][] = [
      [-HISTORY_DAYS - 1, round2(price * startFactor)],
      [
        -Math.round(rand(60, 75)),
        round2(price * (startFactor + (1 - startFactor) * rand(0.4, 0.7))),
      ],
      [-Math.round(rand(25, 45)), round2(price)],
    ]
    const jump = PRICE_JUMPS[id]
    if (jump) steps.push([-Math.round(rand(3, 8)), round2(price * (1 + jump))])
    priceSteps.set(id, steps)
    bo.ingredients.push({
      id,
      sku: `${SKU_PREFIX[category]}-${String(skuCounters[category]).padStart(3, '0')}`,
      nameEn: en,
      nameAr: ar,
      category,
      baseUnit,
      purchaseUnit,
      purchaseFactor: factor,
      minStock: 0,
      reorderQty: 1,
      defaultSupplierId: `sup_${supplier}`,
      avgCost: roundQty(steps[0]![1] / factor, 6),
      lastPrice: steps[0]![1],
      shelfLifeDays: shelf,
      storage,
      isActive: true,
      createdAt: iso(start - 30 * DAY),
      updatedAt: iso(start - 30 * DAY),
    })
  }
  const ingById = new Map(bo.ingredients.map((i) => [i.id, i]))
  const priceAt = (id: string, offset: number) => {
    let price = 0
    for (const [from, p] of priceSteps.get(id)!) if (offset >= from) price = p
    return price
  }

  /* ─── Recipes, preps, modifier library ─────────────────────────────── */

  const prepUnits = new Map(PREP_DEFS.map((p) => [p.id, p.unit]))
  const toLines = (defs: LineDef[], scale = 1): RecipeLine[] =>
    defs.map(([ref, qty, unit, wastage], i) => {
      const isPrep = ref.startsWith('@')
      const refId = isPrep ? ref.slice(1) : ref
      return {
        id: `l${i + 1}`,
        kind: isPrep ? 'prep' : 'ingredient',
        refId,
        qty: roundQty(qty * scale, 4),
        unit: unit ?? (isPrep ? prepUnits.get(refId)! : ingById.get(refId)!.baseUnit),
        wastagePct: wastage ?? 0,
        note: '',
      }
    })

  bo.preps = PREP_DEFS.map((p): PrepItem => ({
    id: p.id,
    nameEn: p.en,
    nameAr: p.ar,
    yieldQty: p.yield,
    yieldUnit: p.unit,
    lines: toLines(p.lines),
    steps: p.steps,
    shelfLifeHours: p.hours,
    isActive: true,
    updatedAt: iso(now - 40 * DAY),
  }))

  for (const item of items) {
    const defs = RECIPE_DEFS[item.id] ?? []
    const sizes = item.sizes.length ? item.sizes.map((s) => s.id) : [null]
    sizes.forEach((sizeId, i) => {
      const scale =
        i === 0 || !sizeId ? 1 : (SIZE_SCALE[`${item.id}:${sizeId}`] ?? SIZE_SCALE[sizeId] ?? 1)
      const recipe: ItemRecipe = {
        id: `rcp_${item.id}${sizeId ? `_${sizeId}` : ''}`,
        itemId: item.id,
        sizeId,
        lines: toLines(defs, scale),
        steps: [],
        photo: null,
        updatedAt: iso(now - Math.round(rand(10, 80)) * DAY),
        updatedBy: chef.id,
      }
      bo.recipes.push(recipe)
    })
  }

  const libraryId = (groupId: string, firstOptionId: string | undefined) =>
    GROUP_LIBRARY_IDS[`${groupId}:${firstOptionId}`] ?? groupId
  for (const item of items) {
    const links: ItemAdmin['modifierLinks'] = []
    for (const group of item.modifierGroups) {
      const libId = libraryId(group.id, group.options[0]?.id)
      if (!bo.modifierGroups.some((g) => g.id === libId)) {
        const def: ModifierGroupDef = {
          id: libId,
          key: group.id,
          nameEn: group.nameEn,
          nameAr: group.nameAr,
          min: group.min,
          max: group.max,
          options: group.options.map((o) => ({
            ...o,
            ingredients: toLines(OPTION_LINES[`${libId}:${o.id}`] ?? []),
          })),
        }
        bo.modifierGroups.push(def)
      }
      links.push({ groupId: libId, min: group.min, max: group.max })
    }
    const prices = (price: number, delivery: number): ChannelPrices => ({
      dineIn: price,
      takeaway: price,
      delivery,
      aggregator: Math.ceil(delivery * 1.08),
    })
    const base = `62910${item.code.padStart(5, '0')}00`.slice(0, 12)
    const sum = [...base].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0)
    bo.itemAdmin[item.id] = {
      itemId: item.id,
      channelPrices: prices(item.price, item.deliveryPrice),
      sizePrices: Object.fromEntries(
        item.sizes.map((s) => [s.id, prices(s.price, s.deliveryPrice)]),
      ),
      barcode: `${base}${(10 - (sum % 10)) % 10}`,
      branchIds: [],
      days: [0, 1, 2, 3, 4, 5, 6],
      soldOutUntil: item.id === 'seared-hammour' && !item.isAvailable ? iso(at(1, 11)) : null,
      modifierLinks: links,
      isVisible: true,
    }
  }
  for (const category of input.categories) {
    const first = items.find((i) => i.categoryId === category.id)
    bo.categoryAdmin[category.id] = {
      categoryId: category.id,
      isVisible: true,
      branchIds: [],
      image: first?.images[0] ?? null,
    } satisfies CategoryAdmin
  }

  /* ─── Deals ─────────────────────────────────────────────────────────── */

  const dealBase: Pick<
    Deal,
    | 'startsOn'
    | 'endsOn'
    | 'components'
    | 'price'
    | 'buyQty'
    | 'getQty'
    | 'itemIds'
    | 'discountPct'
    | 'categoryIds'
    | 'days'
    | 'window'
  > = {
    startsOn: null,
    endsOn: null,
    components: [],
    price: 0,
    buyQty: 1,
    getQty: 1,
    itemIds: [],
    discountPct: 0,
    categoryIds: [],
    days: [],
    window: null,
  }
  const deals: Deal[] = [
    ...COMBO_DEFS.map((c, i): Deal => ({
      ...dealBase,
      id: c.id,
      kind: 'combo',
      nameEn: c.en,
      nameAr: c.ar,
      isActive: true,
      components: c.components.map(([itemId, sizeId, qty]) => ({ itemId, sizeId, qty })),
      price: c.price,
      createdAt: iso(now - (50 - i * 12) * DAY),
    })),
    {
      ...dealBase,
      id: 'deal_cheesecake',
      kind: 'bogo',
      nameEn: 'Cheesecake Wednesday',
      nameAr: 'أربعاء التشيز كيك',
      isActive: true,
      buyQty: 2,
      getQty: 1,
      itemIds: ['ny-cheesecake', 'blueberry-cheesecake'],
      days: [3],
      createdAt: iso(now - 20 * DAY),
    },
    {
      ...dealBase,
      id: 'deal_happy_hour',
      kind: 'happyHour',
      nameEn: 'Afternoon drinks',
      nameAr: 'مشروبات العصر',
      isActive: true,
      discountPct: 25,
      categoryIds: ['drinks'],
      days: [0, 1, 2, 3, 4],
      window: { from: '15:00', to: '18:00' },
      createdAt: iso(now - 35 * DAY),
    },
    {
      ...dealBase,
      id: 'deal_iftar',
      kind: 'combo',
      nameEn: 'Iftar box',
      nameAr: 'صندوق الإفطار',
      isActive: true,
      startsOn: addDays(today, 60),
      endsOn: addDays(today, 90),
      components: [
        { itemId: 'lentil-soup', sizeId: null, qty: 1 },
        { itemId: 'mezze-platter', sizeId: 'for-2', qty: 1 },
        { itemId: 'mixed-grill-platter', sizeId: null, qty: 1 },
      ],
      price: 179,
      createdAt: iso(now - 4 * DAY),
    },
  ]
  bo.deals = deals.filter((d) => d.components.every((c) => itemById.has(c.itemId)))

  /* ─── Sales model ──────────────────────────────────────────────────── */

  const ctx = costContext(bo)
  const keys: { key: string; item: MenuItem; sizeId: string | null; share: number }[] = []
  for (const item of items) {
    if (!item.sizes.length) keys.push({ key: item.id, item, sizeId: null, share: 1 })
    const splits = item.sizes.length === 3 ? [0.3, 0.5, 0.2] : [0.65, 0.35]
    item.sizes.forEach((s, i) =>
      keys.push({ key: `${item.id}:${s.id}`, item, sizeId: s.id, share: splits[i] ?? 0.2 }),
    )
  }
  const keyIndex = new Map(keys.map((k, i) => [k.key, i]))
  bo.sales.keys = keys.map((k) => k.key)
  const usage = keys.map((k) => portionUsage(bo, ctx, k.item, k.sizeId))

  // Days the order history covers (POS, waiter, QR, web, aggregators) for this branch
  const ordersByDay = new Map<string, Order[]>()
  for (const order of input.orders) {
    if (order.branchId !== branch.id) continue
    const date = dubaiDate(Date.parse(order.createdAt))
    ordersByDay.set(date, [...(ordersByDay.get(date) ?? []), order])
  }
  const realDays = new Set(
    [...ordersByDay].filter(([date, list]) => list.length >= 10 && date < today).map(([d]) => d),
  )
  const portionsOf = (list: Order[]) =>
    list.reduce(
      (s, o) => s + o.items.reduce((t, i) => t + (consumesStock(o, i) ? i.quantity : 0), 0),
      0,
    )
  const baseMean = keys.reduce((s, k) => s + (k.item.popularity / 30) * k.share, 0)
  const realMean = realDays.size
    ? [...realDays].reduce((s, d) => s + portionsOf(ordersByDay.get(d)!), 0) / realDays.size
    : baseMean
  /** Calibrates popularity to the branch's real order volume */
  const volume = realMean / baseMean

  const avgDaily = new Map<string, number>()
  keys.forEach((k, i) => {
    const perDay = (k.item.popularity / 30) * k.share * volume
    for (const [ing, qty] of usage[i]!) avgDaily.set(ing, (avgDaily.get(ing) ?? 0) + qty * perDay)
  })
  // Real orders also use optional modifiers (extra scoops, add-ons) that the portion model leaves
  // out; plan stock on whichever is higher so those ingredients get reordered too.
  if (realDays.size) {
    const realUse = new Map<string, number>()
    for (const date of realDays)
      for (const order of ordersByDay.get(date)!)
        for (const line of order.items) {
          if (!consumesStock(order, line)) continue
          try {
            for (const [ing, qty] of explodeRecipe(orderItemLines(bo, line), ctx, line.quantity))
              realUse.set(ing, (realUse.get(ing) ?? 0) + qty)
          } catch {
            /* a broken recipe consumes nothing */
          }
        }
    for (const [ing, total] of realUse)
      avgDaily.set(ing, Math.max(avgDaily.get(ing) ?? 0, total / realDays.size))
  }
  const nice = (qty: number, unit: Ingredient['baseUnit']) =>
    unit === 'piece'
      ? qty < 3
        ? Math.ceil(qty * 2) / 2
        : Math.ceil(qty)
      : qty < 1000
        ? Math.ceil(qty / 10) * 10
        : Math.ceil(qty / 100) * 100
  for (const ing of bo.ingredients) {
    const use = avgDaily.get(ing.id) ?? 0
    ing.minStock = nice(Math.max(use * 2.5, ing.baseUnit === 'piece' ? 1 : 50), ing.baseUnit)
    ing.reorderQty = Math.max(1, Math.ceil((use * 5) / ing.purchaseFactor))
  }

  /** Portions sold per key and the raw stock they used, for one day. */
  const daySales = (offset: number) => {
    const date = addDays(today, offset)
    const sold = new Array<number>(keys.length).fill(0)
    const need = new Map<string, number>()
    const real = realDays.has(date) ? ordersByDay.get(date)! : null
    if (real) {
      for (const order of real)
        for (const line of order.items) {
          if (!consumesStock(order, line)) continue
          const i = keyIndex.get(line.sizeId ? `${line.itemId}:${line.sizeId}` : line.itemId)
          if (i !== undefined) sold[i] = (sold[i] ?? 0) + line.quantity
          bo.synced[line.id] = 1
          try {
            for (const [ing, qty] of explodeRecipe(orderItemLines(bo, line), ctx, line.quantity))
              need.set(ing, (need.get(ing) ?? 0) + qty)
          } catch {
            /* a broken recipe consumes nothing */
          }
        }
      return { sold, need }
    }
    const trend = 0.9 + 0.1 * ((offset + HISTORY_DAYS) / HISTORY_DAYS)
    keys.forEach((k, i) => {
      if (offset >= -4 && (k.item.id === 'seared-hammour' || k.item.id === 'mango-juice')) return
      const mean = (k.item.popularity / 30) * k.share * volume * DOW_FACTOR[dowOf(offset)]! * trend
      const qty = Math.max(0, Math.round(mean * rand(0.78, 1.22)))
      sold[i] = qty
      if (qty) for (const [ing, per] of usage[i]!) need.set(ing, (need.get(ing) ?? 0) + per * qty)
    })
    return { sold, need }
  }

  /* ─── Opening stock ────────────────────────────────────────────────── */

  const meta = (userId: string | null, ms: number, ref: MoveMeta['ref'], reason?: string) =>
    ({ at: ms, userId, ref, reason: reason ?? null }) satisfies MoveMeta
  for (const ing of bo.ingredients) {
    const use = avgDaily.get(ing.id) ?? 0
    const cover = Math.min(Math.max(ing.shelfLifeDays - 1, 2), 10)
    receiveStock(
      bo,
      {
        ingredientId: ing.id,
        storeId: homeStore(bo, ing, branch.id).id,
        qty: nice(use * cover + ing.minStock, ing.baseUnit),
        unitCost: ing.avgCost,
        source: null,
        type: 'adjustment',
        updateAverage: false,
      },
      meta(storekeeper.id, start, { kind: 'opening', id: 'opening', label: 'opening' }, 'opening'),
    )
  }

  /* ─── Helpers for the day loop ─────────────────────────────────────── */

  const shrink = new Map<string, number>()
  const shrinkPct = new Map(
    bo.ingredients.map((i) => [i.id, SHRINK[i.id] ?? (chance(0.08) ? -0.015 : rand(0, 0.03))]),
  )
  const pendingSales = new Map<string, number>()
  let salesFrom = addDays(today, -HISTORY_DAYS)
  /** Records the period's sales as one movement per ingredient and store. */
  const flushSales = (offset: number) => {
    const to = addDays(today, offset)
    for (const [k, qty] of pendingSales) {
      const [ing, store] = k.split('|') as [string, string]
      addMovement(bo, 'sale', ing, store, -qty, ingById.get(ing)!.avgCost, {
        at: at(offset, 22),
        userId: null,
        ref: { kind: 'sales', id: `S-${salesFrom}`, label: `${salesFrom}|${to}` },
      })
    }
    pendingSales.clear()
    salesFrom = addDays(to, 1)
  }

  const deliversOn = (supplierId: string, offset: number) => {
    const days = supplierDays.get(supplierId) ?? []
    return offset < -DETAIL_DAYS ? days[0] === dowOf(offset) : days.includes(dowOf(offset))
  }
  const daysToNext = (supplierId: string, offset: number) => {
    for (let d = 1; d <= 14; d++) if (deliversOn(supplierId, offset + d)) return d
    return 7
  }

  const vatRate = 5

  /** The reorder lines a supplier gets for a delivery on `offset`. */
  const reorderLines = (supplierId: string, offset: number, skip: string[] = []) => {
    const gap = daysToNext(supplierId, offset)
    const lines: PoLine[] = []
    for (const ing of bo.ingredients) {
      if (ing.defaultSupplierId !== supplierId || skip.includes(ing.id)) continue
      if (FORCE_OUT.includes(ing.id) && offset > -12) continue
      if (FORCE_LOW.includes(ing.id) && offset > -6) continue
      const use = avgDaily.get(ing.id) ?? 0
      if (use <= 0) continue
      const stock = onHand(bo, ing.id)
      if (stock - use * gap >= ing.minStock + use) continue
      const longLife = ing.shelfLifeDays >= 30
      const cover = Math.min(
        Math.max(gap + 1.5, longLife ? 30 : 0),
        Math.max(gap + 0.5, ing.shelfLifeDays - 1),
      )
      const qty = Math.ceil((use * cover + ing.minStock - stock) / ing.purchaseFactor)
      if (qty < 1) continue
      lines.push({
        id: `l${lines.length + 1}`,
        ingredientId: ing.id,
        purchaseUnit: ing.purchaseUnit,
        factor: ing.purchaseFactor,
        qty,
        unitPrice: ing.lastPrice,
        receivedQty: 0,
      })
    }
    return lines
  }

  const makePo = (
    supplierId: string,
    lines: PoLine[],
    orderMs: number,
    expected: string,
    status: PurchaseOrder['status'],
  ): PurchaseOrder => {
    const totals = poTotals(lines, vatRate)
    const approved =
      totals.total > bo.settings.poApprovalThreshold &&
      status !== 'draft' &&
      status !== 'pendingApproval' &&
      status !== 'cancelled'
    const sent = status !== 'draft' && status !== 'pendingApproval' && status !== 'cancelled'
    const po: PurchaseOrder = {
      id: nextId(bo, 'po'),
      number: nextNumber(bo, 'PO', orderMs),
      supplierId,
      branchId: branch.id,
      storeId: storeId('main'),
      status,
      orderDate: iso(orderMs),
      expectedDate: expected,
      lines,
      notes: '',
      vatRate,
      ...totals,
      createdBy: storekeeper.id,
      approvedBy: approved ? manager.id : null,
      approvedAt: approved ? iso(orderMs + 40 * 60_000) : null,
      sentAt: sent ? iso(orderMs + (approved ? 55 : 10) * 60_000) : null,
      sentVia: sent ? (chance(0.6) ? 'email' : 'whatsapp') : null,
      createdAt: iso(orderMs),
      updatedAt: iso(orderMs),
    }
    if (approved)
      log(
        orderMs + 40 * 60_000,
        manager,
        'approved',
        'purchasing',
        { id: po.id, label: po.number },
        [{ field: 'total', before: null, after: po.total }],
      )
    bo.purchaseOrders.push(po)
    return po
  }

  const supplierCode = (supplierId: string) =>
    bo.suppliers
      .find((s) => s.id === supplierId)!
      .nameEn.split(/\s+/)
      .filter((w) => /^[A-Z]/.test(w))
      .map((w) => w[0])
      .join('')
      .slice(0, 3)

  const pay = (
    supplierId: string,
    invoices: SupplierInvoice[],
    ms: number,
    method: SupplierPayment['method'],
    fraction = 1,
  ) => {
    const allocations = invoices
      .map((inv) => ({ invoiceId: inv.id, amount: round2((inv.total - inv.paid) * fraction) }))
      .filter((a) => a.amount > 0)
    if (!allocations.length) return
    for (const a of allocations) {
      const inv = invoices.find((i) => i.id === a.invoiceId)!
      inv.paid = round2(inv.paid + a.amount)
    }
    bo.payments.push({
      id: nextId(bo, 'pay'),
      number: nextNumber(bo, 'PAY', ms),
      supplierId,
      date: dubaiDate(ms),
      method,
      reference:
        method === 'cheque'
          ? `CHQ ${Math.floor(rand(100000, 999999))}`
          : method === 'bankTransfer'
            ? `FT${Math.floor(rand(10000000, 99999999))}`
            : '',
      amount: round2(allocations.reduce((s, a) => s + a.amount, 0)),
      allocations,
      createdBy: method === 'cash' ? storekeeper.id : accountant.id,
      createdAt: iso(ms),
    })
  }

  const invoiceGrn = (grn: GoodsReceipt, ms: number) => {
    const supplier = bo.suppliers.find((s) => s.id === grn.supplierId)!
    const invoice: SupplierInvoice = {
      id: nextId(bo, 'inv'),
      number: `${supplierCode(grn.supplierId)}-${Math.floor(rand(20000, 89999))}`,
      supplierId: grn.supplierId,
      grnIds: [grn.id],
      invoiceDate: dubaiDate(ms),
      dueDate: addDays(dubaiDate(ms), TERM_DAYS[supplier.paymentTerms]),
      subtotal: grn.subtotal,
      vat: grn.vat,
      total: grn.total,
      paid: 0,
      createdAt: iso(ms + 3_600_000),
    }
    grn.invoiceId = invoice.id
    bo.invoices.push(invoice)
    if (supplier.paymentTerms === 'cash') pay(supplier.id, [invoice], ms + 30 * 60_000, 'cash')
  }

  /** Receives what is still open on a PO (or the `short` quantities). */
  const receivePo = (
    po: PurchaseOrder,
    offset: number,
    ms: number,
    opts: { short?: Record<string, number>; invoice?: boolean } = {},
  ) => {
    const lines: GoodsReceipt['lines'] = []
    for (const line of po.lines) {
      const open = line.qty - line.receivedQty
      if (open <= 0) continue
      const received = opts.short?.[line.ingredientId] ?? open
      if (received <= 0) continue
      const ing = ingById.get(line.ingredientId)!
      lines.push({
        poLineId: line.id,
        ingredientId: line.ingredientId,
        purchaseUnit: line.purchaseUnit,
        factor: line.factor,
        orderedQty: open,
        receivedQty: received,
        damagedQty: received >= 2 && chance(0.02) ? 1 : 0,
        unitPrice: priceAt(line.ingredientId, offset),
        poPrice: line.unitPrice,
        expiryDate:
          ing.shelfLifeDays > 0 ? addDays(addDays(today, offset), ing.shelfLifeDays) : null,
      })
      line.receivedQty += received
    }
    if (!lines.length) return null
    const grn: GoodsReceipt = {
      id: nextId(bo, 'grn'),
      number: nextNumber(bo, 'GRN', ms),
      poId: po.id,
      poNumber: po.number,
      supplierId: po.supplierId,
      storeId: po.storeId,
      receivedAt: iso(ms),
      receivedBy: storekeeper.id,
      supplierRef: `DN-${Math.floor(rand(10000, 99999))}`,
      lines,
      ...poTotals(
        lines.map((l) => ({ qty: l.receivedQty - l.damagedQty, unitPrice: l.unitPrice })),
        vatRate,
      ),
      invoiceId: null,
      note: '',
    }
    bo.receipts.push(grn)
    for (const l of lines) {
      const ing = ingById.get(l.ingredientId)!
      const accepted = l.receivedQty - l.damagedQty
      if (accepted > 0)
        receiveStock(
          bo,
          {
            ingredientId: ing.id,
            storeId: homeStore(bo, ing, branch.id).id,
            qty: accepted * l.factor,
            unitCost: l.unitPrice / l.factor,
            expiryDate: l.expiryDate,
            source: grn.number,
            type: 'purchase',
            updateAverage: true,
          },
          meta(storekeeper.id, ms, { kind: 'grn', id: grn.id, label: grn.number }),
        )
      ing.lastPrice = l.unitPrice
      ing.updatedAt = iso(ms)
    }
    po.status = po.lines.every((l) => l.receivedQty >= l.qty) ? 'received' : 'partiallyReceived'
    po.updatedAt = iso(ms)
    if (opts.invoice !== false) invoiceGrn(grn, ms)
    return grn
  }

  const defaultModifierLines = (item: MenuItem): RecipeLine[] =>
    item.modifierGroups
      .filter((g) => g.min >= 1)
      .flatMap((g) => {
        const option = bo.modifierGroups.find((m) => m.id === libraryId(g.id, g.options[0]?.id))
          ?.options[0]
        return (option?.ingredients ?? []).map((l) => ({ ...l, qty: l.qty * g.min }))
      })

  const logWaste = (entry: Omit<WasteEntry, 'id' | 'cost' | 'photo' | 'createdAt'>, ms: number) => {
    const id = nextId(bo, 'w')
    const m = meta(entry.createdBy, ms, { kind: 'waste', id, label: entry.reason }, entry.reason)
    let cost = 0
    if (entry.kind === 'ingredient') {
      const ing = ingById.get(entry.ingredientId!)!
      const qty = roundQty(Math.min(entry.qty, Math.max(onHand(bo, ing.id, [entry.storeId]), 0)), 2)
      if (qty <= 0) return
      entry.qty = qty
      issueStock(bo, { ingredientId: ing.id, qty, storeIds: [entry.storeId], type: 'waste' }, m)
      cost = qty * ing.avgCost
    } else {
      const item = itemById.get(entry.itemId!)!
      const recipe = bo.recipes.find((r) => r.itemId === item.id && r.sizeId === entry.sizeId)
      const lines = [...(recipe?.lines ?? []), ...defaultModifierLines(item)]
      for (const [ingId, qty] of explodeRecipe(lines, ctx, entry.qty)) {
        const ing = ingById.get(ingId)!
        issueStock(
          bo,
          { ingredientId: ingId, qty, storeIds: issuePriority(bo, ing, branch.id), type: 'waste' },
          m,
        )
        cost += qty * ing.avgCost
      }
    }
    bo.waste.push({ ...entry, id, cost: round2(cost), photo: null, createdAt: iso(ms) })
  }

  const runCount = (
    offset: number,
    opts: {
      name: string
      type: StockCount['type']
      template: StockCount['template']
      storeIds: string[]
      categories: Ingredient['category'][]
      status: StockCount['status']
      countedShare?: number
      blind?: boolean
    },
  ) => {
    const ms = at(offset, 22, 30)
    const lines: CountLine[] = []
    const withShrink = opts.status === 'approved' || opts.status === 'submitted'
    for (const ing of bo.ingredients) {
      if (opts.categories.length && !opts.categories.includes(ing.category)) continue
      const home = homeStore(bo, ing, branch.id).id
      const stores = opts.storeIds.filter((s) => s === home || onHand(bo, ing.id, [s]) !== 0)
      if (!stores.length) continue
      const largest = stores.reduce((a, b) =>
        onHand(bo, ing.id, [b]) > onHand(bo, ing.id, [a]) ? b : a,
      )
      const loss = withShrink ? (shrink.get(ing.id) ?? 0) : 0
      for (const s of stores) {
        const systemQty = onHand(bo, ing.id, [s])
        const physical = Math.max(0, systemQty - (s === largest ? loss : 0))
        const step = ing.baseUnit === 'piece' ? 0.5 : 10
        const counted =
          opts.countedShare !== undefined && !chance(opts.countedShare)
            ? null
            : Math.max(0, Math.round(physical / step) * step)
        lines.push({
          ingredientId: ing.id,
          storeId: s,
          systemQty,
          countedQty: counted,
          unitCost: ing.avgCost,
        })
      }
    }
    const count: StockCount = {
      id: nextId(bo, 'cnt'),
      number: nextNumber(bo, 'CNT', ms),
      name: opts.name,
      type: opts.type,
      template: opts.template,
      storeIds: opts.storeIds,
      categories: opts.categories,
      blind: opts.blind ?? false,
      status: opts.status,
      lines,
      createdBy: storekeeper.id,
      createdAt: iso(ms - 90 * 60_000),
      submittedAt: opts.status === 'inProgress' ? null : iso(ms),
      approvedBy: null,
      approvedAt: null,
    }
    bo.counts.push(count)
    if (opts.status === 'approved') {
      const approvedMs = at(offset + 1, 7, 30)
      count.approvedBy = manager.id
      count.approvedAt = iso(approvedMs)
      for (const line of lines) {
        if (line.countedQty === null) continue
        adjustStock(
          bo,
          {
            ingredientId: line.ingredientId,
            storeId: line.storeId,
            delta: roundQty(line.countedQty - line.systemQty),
            type: 'count_variance',
          },
          meta(manager.id, approvedMs, { kind: 'count', id: count.id, label: count.number }),
        )
        shrink.delete(line.ingredientId)
      }
      const value = lines.reduce(
        (s, l) => s + ((l.countedQty ?? l.systemQty) - l.systemQty) * l.unitCost,
        0,
      )
      log(approvedMs, manager, 'approved', 'inventory', { id: count.id, label: count.number }, [
        { field: 'varianceValue', before: null, after: round2(value) },
      ])
    }
    return count
  }

  /* ─── Day loop ─────────────────────────────────────────────────────── */

  const COUNT_DAYS = new Set([-62, -32, -2])
  const ADJUST_DAYS = new Set(Array.from({ length: 15 }, () => -Math.round(rand(3, 88))))
  const RETURN_DAYS = new Set([-80, -64, -47, -30, -16, -5])
  const PERISHABLE = bo.ingredients.filter(
    (i) =>
      i.shelfLifeDays <= 21 &&
      ['produce', 'herbs', 'dairy', 'fruit', 'bakery', 'meat', 'poultry', 'seafood'].includes(
        i.category,
      ),
  )
  const WASTE_REASONS: WasteReason[] = [
    'spoiled',
    'spoiled',
    'expired',
    'expired',
    'overproduction',
    'dropped',
  ]
  const ITEM_WASTE_REASONS: WasteReason[] = ['wrongOrder', 'dropped', 'overproduction', 'staffMeal']

  /**
   * Service never runs a normal ingredient below zero: when the day's sales need more than the
   * shelves hold, an urgent order from its usual supplier comes in that day. (Forced shortages
   * are capped instead.)
   */
  const coverNeed = (offset: number, need: Map<string, number>, ms: number) => {
    const urgent = new Map<string, PoLine[]>()
    for (const [ingId, qty] of need) {
      const ing = ingById.get(ingId)
      if (!ing?.defaultSupplierId || FORCE_OUT.includes(ingId) || FORCE_LOW.includes(ingId))
        continue
      const short = qty - onHand(bo, ingId)
      if (short <= 0) continue
      const lines = urgent.get(ing.defaultSupplierId) ?? []
      lines.push({
        id: `l${lines.length + 1}`,
        ingredientId: ingId,
        purchaseUnit: ing.purchaseUnit,
        factor: ing.purchaseFactor,
        qty: Math.ceil((short + ing.minStock) / ing.purchaseFactor),
        unitPrice: ing.lastPrice,
        receivedQty: 0,
      })
      urgent.set(ing.defaultSupplierId, lines)
    }
    for (const [supplierId, lines] of urgent) {
      const supplier = bo.suppliers.find((x) => x.id === supplierId)!
      const po = makePo(supplierId, lines, ms - 90 * 60_000, addDays(today, offset), 'sent')
      po.notes = 'Urgent order for the day’s service'
      receivePo(po, offset, ms, {
        invoice: !(offset >= -2 && TERM_DAYS[supplier.paymentTerms] > 0),
      })
    }
  }

  /**
   * One delivery in the last week arrives short, so a partially received PO exists whatever the
   * weekday. Only lines whose stock still covers demand until the next delivery (with margin)
   * are shorted, so the shortfall never empties the shelves.
   */
  let shortDone = false
  const shortLines = (po: PurchaseOrder, offset: number) => {
    const days = daysToNext(po.supplierId, offset) + 1
    const safe = po.lines
      .filter((l) => l.qty >= 2)
      .map((l) => {
        const received = l.qty - Math.max(1, Math.floor(l.qty / 2))
        const use = (avgDaily.get(l.ingredientId) ?? 0) * days * 1.5
        return { l, received, margin: onHand(bo, l.ingredientId) + received * l.factor - use }
      })
      .filter((x) => x.margin > 0)
      .sort((x, y) => y.margin - x.margin)
      .slice(0, 2)
    return safe.length
      ? Object.fromEntries(safe.map((x) => [x.l.ingredientId, x.received]))
      : undefined
  }

  for (let offset = -HISTORY_DAYS; offset <= -1; offset++) {
    const date = addDays(today, offset)
    const dow = dowOf(offset)

    // 08:00 – deliveries (the PO went out the afternoon before)
    for (const supplier of bo.suppliers) {
      if (!deliversOn(supplier.id, offset)) continue
      const lines = reorderLines(supplier.id, offset)
      if (!lines.length) continue
      const po = makePo(
        supplier.id,
        lines,
        at(offset - 1, 16, Math.round(rand(0, 50))),
        date,
        'sent',
      )
      const short = !shortDone && offset >= -7 ? shortLines(po, offset) : undefined
      if (short) shortDone = true
      receivePo(po, offset, at(offset, 8, Math.round(rand(0, 150))), {
        short,
        invoice: !(offset >= -2 && TERM_DAYS[supplier.paymentTerms] > 0),
      })
    }
    if (offset === -21) {
      const lines = reorderLines('sup_spice', -14).slice(0, 3)
      const po = makePo(
        'sup_spice',
        lines.length
          ? lines
          : [
              {
                id: 'l1',
                ingredientId: 'cumin',
                purchaseUnit: 'bag',
                factor: 1000,
                qty: 2,
                unitPrice: ingById.get('cumin')!.lastPrice,
                receivedQty: 0,
              },
            ],
        at(offset, 11),
        addDays(date, 2),
        'cancelled',
      )
      po.notes = 'Duplicate of an earlier order'
    }

    // 09:00 – Sunday transfer from the main store to the kitchen (last six weeks)
    if (dow === 0 && offset >= -42) {
      const ms = at(offset, 9)
      const transfer: StockTransfer = {
        id: nextId(bo, 'trf'),
        number: nextNumber(bo, 'TRF', ms),
        fromStoreId: storeId('main'),
        toStoreId: storeId('kitchen'),
        status: 'received',
        lines: [],
        note: '',
        createdAt: iso(ms - 30 * 60_000),
        createdBy: chef.id,
        sentAt: iso(ms),
        receivedAt: iso(ms + 25 * 60_000),
        receivedBy: chef.id,
      }
      const candidates = bo.ingredients
        .filter((i) => homeStore(bo, i, branch.id).kind === 'main' && i.storage !== 'dry')
        .sort((a, b) => (avgDaily.get(b.id) ?? 0) - (avgDaily.get(a.id) ?? 0))
        .slice(0, 10)
      for (const ing of candidates) {
        const available = onHand(bo, ing.id, [storeId('main')])
        const qty = nice(Math.min((avgDaily.get(ing.id) ?? 0) * 2, available * 0.8), ing.baseUnit)
        if (qty <= 0 || qty > available) continue
        transferStock(
          bo,
          {
            ingredientId: ing.id,
            qty,
            fromStoreId: storeId('main'),
            toStoreId: storeId('kitchen'),
          },
          meta(chef.id, ms, { kind: 'transfer', id: transfer.id, label: transfer.number }),
        )
        transfer.lines.push({ ingredientId: ing.id, qty, receivedQty: qty })
      }
      if (transfer.lines.length) bo.transfers.push(transfer)
    }

    // Service – sales consumption (recorded per period below)
    const { sold, need } = daySales(offset)
    bo.sales.days[date] = sold
    coverNeed(offset, need, at(offset, 11))
    for (const [ingId, rawQty] of need) {
      const ing = ingById.get(ingId)
      if (!ing) continue
      // Forced shortages (and a rare damaged unit on an urgent order) stop at the shelf
      const qty = Math.min(roundQty(rawQty, 3), Math.max(onHand(bo, ingId), 0))
      if (qty <= 0) continue
      const allocations = issueStock(
        bo,
        { ingredientId: ingId, qty, storeIds: issuePriority(bo, ing, branch.id), type: 'sale' },
        { at: at(offset, 15), userId: null, ref: null, record: false },
      )
      for (const a of allocations) {
        const k = `${ingId}|${a.storeId}`
        pendingSales.set(k, roundQty((pendingSales.get(k) ?? 0) + a.qty, 3))
      }
      shrink.set(ingId, (shrink.get(ingId) ?? 0) + qty * shrinkPct.get(ingId)!)
    }

    // 16:00 – waste
    if (chance(0.75)) {
      const ing = pick(PERISHABLE)
      const home = homeStore(bo, ing, branch.id)
      logWaste(
        {
          kind: 'ingredient',
          ingredientId: ing.id,
          itemId: null,
          sizeId: null,
          storeId: home.kind === 'main' && chance(0.5) ? storeId('kitchen') : home.id,
          qty:
            ing.baseUnit === 'piece'
              ? ing.purchaseFactor === 1
                ? 0.25
                : Math.ceil(rand(1, 4))
              : Math.round(rand(150, 1200) / 10) * 10,
          unit: ing.baseUnit,
          reason: pick(WASTE_REASONS),
          note: '',
          createdBy: chance(0.5) ? chef.id : storekeeper.id,
        },
        at(offset, 16, Math.round(rand(0, 59))),
      )
    }
    if (offset % 6 === 0) {
      const item = pick(items.filter((i) => !i.isCombo))
      logWaste(
        {
          kind: 'item',
          ingredientId: null,
          itemId: item.id,
          sizeId: item.sizes[0]?.id ?? null,
          storeId: storeId('kitchen'),
          qty: chance(0.7) ? 1 : 2,
          unit: 'portion',
          reason: pick(ITEM_WASTE_REASONS),
          note: '',
          createdBy: chef.id,
        },
        at(offset, 20, Math.round(rand(0, 59))),
      )
    }

    // 17:00 – manual adjustments
    if (ADJUST_DAYS.has(offset)) {
      const ing = pick(bo.ingredients.filter((i) => onHand(bo, i.id) > 0))
      const reason = pick(['damage', 'found', 'correction', 'sampling', 'theft'] as const)
      const store = homeStore(bo, ing, branch.id).id
      const available = onHand(bo, ing.id, [store])
      const magnitude = nice((avgDaily.get(ing.id) ?? 1) * rand(0.1, 0.4), ing.baseUnit)
      const delta =
        reason === 'found' || (reason === 'correction' && chance(0.5))
          ? magnitude
          : -Math.min(magnitude, Math.max(available, 0))
      if (delta !== 0) {
        const ms = at(offset, 17, Math.round(rand(0, 59)))
        const number = nextNumber(bo, 'ADJ', ms)
        adjustStock(
          bo,
          { ingredientId: ing.id, storeId: store, delta, type: 'adjustment' },
          meta(storekeeper.id, ms, { kind: 'adjustment', id: number, label: number }, reason),
        )
        log(ms, storekeeper, 'adjusted', 'inventory', { id: ing.id, label: ing.nameEn }, [
          { field: 'qty', before: available, after: roundQty(available + delta) },
          { field: 'reason', before: null, after: reason },
        ])
      }
    }

    // 18:00 – a return to a supplier (quality issue found after delivery)
    if (RETURN_DAYS.has(offset)) {
      const cutoff = iso(at(offset, 0))
      const grn = [...bo.receipts]
        .reverse()
        .find(
          (g) =>
            g.receivedAt < cutoff &&
            g.lines.some((l) => ingById.get(l.ingredientId)!.shelfLifeDays <= 14),
        )
      const line = grn?.lines.find((l) => ingById.get(l.ingredientId)!.shelfLifeDays <= 14)
      if (grn && line) {
        const ing = ingById.get(line.ingredientId)!
        const store = homeStore(bo, ing, branch.id).id
        const qty = Math.min(
          nice(line.receivedQty * line.factor * 0.2, ing.baseUnit),
          onHand(bo, ing.id, [store]),
        )
        if (qty > 0) {
          const ms = at(offset, 18)
          const unitCost = roundQty(line.unitPrice / line.factor, 6)
          const ret: SupplierReturn = {
            id: nextId(bo, 'ret'),
            number: nextNumber(bo, 'RET', ms),
            supplierId: grn.supplierId,
            storeId: store,
            date: dubaiDate(ms),
            reason: pick(['quality', 'damaged', 'expired', 'wrongItem'] as const),
            note: '',
            lines: [{ ingredientId: ing.id, qty, unitCost }],
            ...poTotals([{ qty, unitPrice: unitCost }], vatRate),
            createdBy: storekeeper.id,
            createdAt: iso(ms),
          }
          bo.returns.push(ret)
          issueStock(
            bo,
            { ingredientId: ing.id, qty, storeIds: [store], type: 'return_to_supplier' },
            meta(storekeeper.id, ms, { kind: 'return', id: ret.id, label: ret.number }, ret.reason),
          )
        }
      }
    }

    // Thursday – supplier payments for invoices due within three days
    if (dow === 4) {
      for (const supplier of bo.suppliers) {
        if (supplier.paymentTerms === 'cash') continue
        const due = bo.invoices.filter(
          (inv) =>
            inv.supplierId === supplier.id &&
            inv.paid < inv.total &&
            inv.dueDate <= addDays(date, 3) &&
            !(OVERDUE_SUPPLIERS.includes(supplier.id) && inv.dueDate >= addDays(today, -20)),
        )
        if (!due.length) continue
        pay(
          supplier.id,
          due,
          at(offset, 11, Math.round(rand(0, 50))),
          supplier.paymentTerms === 'net60' ? 'cheque' : 'bankTransfer',
          supplier.id === 'sup_meats' && offset >= -7 ? 0.5 : 1,
        )
      }
    }

    // 22:00 – the period's sales are posted; 22:30 – counts
    if (COUNT_DAYS.has(offset)) {
      flushSales(offset)
      runCount(offset, {
        name: 'Month-end count',
        type: 'full',
        template: 'monthly',
        storeIds: ALL_STORES,
        categories: [],
        status: 'approved',
      })
    } else if (offset === -9) {
      flushSales(offset)
      runCount(offset, {
        name: 'Dairy weekly',
        type: 'partial',
        template: 'weekly',
        storeIds: [storeId('main'), storeId('kitchen')],
        categories: ['dairy'],
        status: 'approved',
      })
    } else if (offset === -1) {
      // Sales post once per count period (and for yesterday): one movement per ingredient and
      // store each time keeps the saved mock DB within its localStorage budget
      flushSales(offset)
    }
  }

  /* ─── This morning ─────────────────────────────────────────────────── */

  // Batches past their expiry go to waste (the storekeeper's morning check)
  for (const batch of [...bo.batches]) {
    if (batch.qty <= 0 || !batch.expiryDate || batch.expiryDate >= today) continue
    const ing = ingById.get(batch.ingredientId)!
    logWaste(
      {
        kind: 'ingredient',
        ingredientId: ing.id,
        itemId: null,
        sizeId: null,
        storeId: batch.storeId,
        qty: roundQty(batch.qty, 2),
        unit: ing.baseUnit,
        reason: 'expired',
        note: '',
        createdBy: storekeeper.id,
      },
      at(0, 7, 15),
    )
  }

  // Awaiting approval and in-progress counts
  runCount(-1, {
    name: 'Proteins spot check',
    type: 'partial',
    template: 'daily',
    storeIds: [storeId('main'), storeId('kitchen'), storeId('freezer')],
    categories: ['meat', 'poultry', 'seafood'],
    status: 'submitted',
  })
  const barCount = runCount(0, {
    name: 'Bar weekly',
    type: 'partial',
    template: 'weekly',
    storeIds: [storeId('bar')],
    categories: [],
    status: 'inProgress',
    countedShare: 0.55,
    blind: true,
  })
  barCount.createdAt = iso(at(0, 9))

  // Open purchase orders: today's and tomorrow's deliveries, a draft, one awaiting approval
  for (const supplier of bo.suppliers)
    for (const offset of [0, 1]) {
      if (!deliversOn(supplier.id, offset)) continue
      const lines = reorderLines(supplier.id, offset, FORCE_LOW)
      if (lines.length)
        makePo(supplier.id, lines, at(offset - 1, 16, 20), addDays(today, offset), 'sent')
    }
  const coffee = ingById.get('coffee-beans')!
  makePo(
    'sup_coffee',
    [
      {
        id: 'l1',
        ingredientId: coffee.id,
        purchaseUnit: coffee.purchaseUnit,
        factor: coffee.purchaseFactor,
        qty: 6,
        unitPrice: coffee.lastPrice,
        receivedQty: 0,
      },
      {
        id: 'l2',
        ingredientId: 'caramel-syrup',
        purchaseUnit: 'bottle',
        factor: 1000,
        qty: 4,
        unitPrice: ingById.get('caramel-syrup')!.lastPrice,
        receivedQty: 0,
      },
    ],
    at(0, 9, 40),
    addDays(today, 3),
    'draft',
  )
  const meatLine = (id: string, qty: number, n: number): PoLine => ({
    id: `l${n}`,
    ingredientId: id,
    purchaseUnit: 'kg',
    factor: 1000,
    qty,
    unitPrice: ingById.get(id)!.lastPrice,
    receivedQty: 0,
  })
  makePo(
    'sup_meats',
    [meatLine('beef-ribeye', 30, 1), meatLine('lamb-rack', 20, 2), meatLine('beef-ribs', 15, 3)],
    at(0, 10, 5),
    addDays(today, 4),
    'pendingApproval',
  ).notes = 'Stock-up for the weekend brunch event'

  // A transfer on its way to the kitchen and a draft
  const sentMs = at(0, 9, 30)
  const sent: StockTransfer = {
    id: nextId(bo, 'trf'),
    number: nextNumber(bo, 'TRF', sentMs),
    fromStoreId: storeId('main'),
    toStoreId: storeId('kitchen'),
    status: 'sent',
    lines: [],
    note: 'Lunch prep',
    createdAt: iso(sentMs - 20 * 60_000),
    createdBy: chef.id,
    sentAt: iso(sentMs),
    receivedAt: null,
    receivedBy: null,
  }
  for (const id of ['tomato', 'cucumber', 'lettuce-romaine', 'chicken-breast']) {
    const ing = ingById.get(id)!
    const available = onHand(bo, id, [storeId('main')])
    const qty = nice(Math.min((avgDaily.get(id) ?? 0) * 1.5, available * 0.5), ing.baseUnit)
    if (qty <= 0 || qty > available) continue
    issueStock(
      bo,
      { ingredientId: id, qty, storeIds: [storeId('main')], type: 'transfer_out' },
      meta(chef.id, sentMs, { kind: 'transfer', id: sent.id, label: sent.number }),
    )
    sent.lines.push({ ingredientId: id, qty, receivedQty: null })
  }
  if (sent.lines.length) bo.transfers.push(sent)
  bo.transfers.push({
    id: nextId(bo, 'trf'),
    number: nextNumber(bo, 'TRF', at(0, 10)),
    fromStoreId: storeId('freezer'),
    toStoreId: storeId('kitchen'),
    status: 'draft',
    lines: [
      { ingredientId: 'shrimp', qty: 2000, receivedQty: null },
      { ingredientId: 'fries', qty: 5000, receivedQty: null },
    ],
    note: '',
    createdAt: iso(at(0, 10)),
    createdBy: chef.id,
    sentAt: null,
    receivedAt: null,
    receivedBy: null,
  })

  /* ─── Menu change history (audit) ──────────────────────────────────── */

  const plain = items.filter((i) => !i.sizes.length)
  for (let i = 0; i < 10; i++) {
    const item = plain[(i * 7) % plain.length]!
    const before = item.price - pick([2, 3, 4, 5])
    log(
      at(-Math.round(rand(3, 80)), 10, Math.round(rand(0, 59))),
      manager,
      'updated',
      'menu',
      { id: item.id, label: item.nameEn },
      [
        { field: 'price', before, after: item.price },
        { field: 'deliveryPrice', before: Math.ceil(before * 1.1), after: item.deliveryPrice },
      ],
    )
  }
  bo.recipes.forEach((recipe, i) => {
    if (i % 9) return
    const item = itemById.get(recipe.itemId)!
    log(
      Date.parse(recipe.updatedAt),
      chef,
      'updated',
      'menu',
      { id: item.id, label: item.nameEn },
      [
        {
          field: 'recipe',
          before: Math.max(recipe.lines.length - 1, 0),
          after: recipe.lines.length,
        },
      ],
    )
  })

  /* ─── Today so far ─────────────────────────────────────────────────── */
  // Today's orders are consumed here rather than on the first read, so a fresh database never
  // opens with negative stock. Whatever service needs beyond the shelves came in on an urgent
  // morning order; the scheduled deliveries above stay open to demo receiving.
  const lastAt = Math.max(dayStart(today), now - 60_000)
  const soldToday = new Array<number>(keys.length).fill(0)
  const needToday = new Map<string, number>()
  for (const order of ordersByDay.get(today) ?? [])
    for (const line of order.items) {
      if (!consumesStock(order, line)) continue
      bo.synced[line.id] = 1
      const i = keyIndex.get(line.sizeId ? `${line.itemId}:${line.sizeId}` : line.itemId)
      if (i !== undefined) soldToday[i] = (soldToday[i] ?? 0) + line.quantity
      try {
        for (const [ing, qty] of explodeRecipe(orderItemLines(bo, line), ctx, line.quantity))
          needToday.set(ing, (needToday.get(ing) ?? 0) + qty)
      } catch {
        /* a broken recipe consumes nothing */
      }
    }
  bo.sales.days[today] = soldToday

  const morning = Math.min(at(0, 7), lastAt)
  coverNeed(0, needToday, morning)

  // Forced shortages (and a rare damaged unit) cap at what is on the shelf, as in the day loop
  const salesToday = new Map<string, number>()
  for (const [ingId, raw] of needToday) {
    const ing = ingById.get(ingId)
    if (!ing) continue
    const qty = Math.min(roundQty(raw, 3), Math.max(onHand(bo, ingId), 0))
    if (qty <= 0) continue
    const allocations = issueStock(
      bo,
      { ingredientId: ingId, qty, storeIds: issuePriority(bo, ing, branch.id), type: 'sale' },
      { at: lastAt, userId: null, ref: null, record: false },
    )
    for (const a of allocations) {
      const k = `${ingId}|${a.storeId}`
      salesToday.set(k, roundQty((salesToday.get(k) ?? 0) + a.qty, 3))
    }
  }
  // Same reference as live syncing (`D-<date>`), so later orders today add to these movements
  for (const [k, qty] of salesToday) {
    const [ing, store] = k.split('|') as [string, string]
    addMovement(bo, 'sale', ing, store, -qty, ingById.get(ing)!.avgCost, {
      at: lastAt,
      userId: null,
      ref: { kind: 'sales', id: `D-${today}`, label: `${today}|${today}` },
    })
  }

  // Forced-out items end exactly at zero: rounding dust is written off as a correction
  for (const id of FORCE_OUT)
    for (const store of bo.stores) {
      const left = onHand(bo, id, [store.id])
      if (left <= 0 || left >= 1) continue
      const number = nextNumber(bo, 'ADJ', morning)
      adjustStock(
        bo,
        { ingredientId: id, storeId: store.id, delta: -left, type: 'adjustment' },
        meta(
          storekeeper.id,
          morning,
          { kind: 'adjustment', id: number, label: number },
          'correction',
        ),
      )
    }

  // Older orders of the branch were settled before this history starts
  for (const [date, list] of ordersByDay)
    if (date < today)
      for (const order of list) for (const line of order.items) bo.synced[line.id] = 1

  bo.movements.sort((a, b) => a[11] - b[11])
  return { bo, audit }
}
