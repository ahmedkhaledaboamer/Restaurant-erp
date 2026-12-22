import type { PricingSettings } from '@/features/cart/lib/pricing'
import type {
  Address,
  Customer,
  LoyaltyTransaction,
} from '@/features/customer-account/schemas/customer.schema'
import type {
  DeliveryZone,
  MenuItem,
  OrderType,
  Promo,
  PublicBranch,
} from '@/features/customer-menu/schemas/menu.schema'
import type {
  OrderRating,
  PaymentMethod,
  PlaceOrderLine,
} from '@/features/order-tracking/schemas/order.schema'
import type { Order } from '@/features/orders/schemas/order.schema'
import type { Branch } from '@/features/settings/schemas/settings.schema'
import type { TableShape } from '@/features/tables/schemas/table.schema'
import type { AreaRecord } from '../ops/types'
import { finalizeOrder } from '../ops/builders'
import { createStorefrontOrder, ITEM_TIMELINE, HANDOVER_TIMELINE } from '../ops/storefront-orders'
import { createFloor } from './floor'
import type { DayHours } from '@/lib/opening-hours'
import { serviceAt, serviceOn } from '../ops/service-hours'

const DAY = 86_400_000
const MIN = 60_000

/* ─── Records only the mock server sees ─────────────────────────────────── */

export interface TableRecord {
  id: string
  token: string
  number: number
  seats: number
  branchId: string
  /* Floor plan */
  areaId: string
  shape: TableShape
  x: number
  y: number
  width: number
  height: number
  rotation: number
  session: {
    id: string
    openedAt: string
    /** Orders on this table (one open bill at a time; QR rounds join it) */
    orderIds: string[]
    billRequestedAt: string | null
    /** Tables merged into this one */
    mergedTableIds: string[]
  } | null
  /** Last "call waiter" / "request bill" per type, for the server-side cooldown */
  lastRequests: Partial<Record<'waiter' | 'bill', string>>
  needsCleaning: boolean
  reservation: { name: string; at: string; guests: number } | null
}

export interface OtpRecord {
  requestId: string
  phone: string
  code: string
  expiresAt: string
  attempts: number
  sentAt: string
}

export interface ShopDb {
  promos: Promo[]
  zones: DeliveryZone[]
  tables: TableRecord[]
  customers: Customer[]
  addresses: Record<string, Address[]>
  loyalty: Record<string, LoyaltyTransaction[]>
  /** customerId → promo codes they can see in "My coupons" */
  coupons: Record<string, string[]>
  otps: OtpRecord[]
  rating: { average: number; count: number }
  nextOrderNumber: number
}

/* ─── Static reference data ─────────────────────────────────────────────── */

export function createPromos(now: number): Promo[] {
  const inDays = (d: number) => new Date(now + d * DAY).toISOString()
  return [
    {
      code: 'WELCOME10',
      type: 'percent',
      value: 10,
      minOrder: 50,
      maxDiscount: 30,
      expiresAt: inDays(365),
      orderTypes: null,
      descriptionEn: '10% off (up to AED 30) on orders over AED 50',
      descriptionAr: 'خصم 10٪ (حتى 30 د.إ) على الطلبات فوق 50 د.إ',
    },
    {
      code: 'FAMILY25',
      type: 'fixed',
      value: 25,
      minOrder: 200,
      maxDiscount: null,
      expiresAt: inDays(180),
      orderTypes: null,
      descriptionEn: 'AED 25 off orders over AED 200',
      descriptionAr: 'خصم 25 د.إ على الطلبات فوق 200 د.إ',
    },
    {
      code: 'DINEIN15',
      type: 'percent',
      value: 15,
      minOrder: 0,
      maxDiscount: 40,
      expiresAt: inDays(90),
      orderTypes: ['dineIn'],
      descriptionEn: '15% off at your table (up to AED 40)',
      descriptionAr: 'خصم 15٪ على طاولتك (حتى 40 د.إ)',
    },
    {
      code: 'GOLD20',
      type: 'percent',
      value: 20,
      minOrder: 100,
      maxDiscount: 50,
      expiresAt: inDays(60),
      orderTypes: null,
      descriptionEn: 'Gold members: 20% off orders over AED 100 (up to AED 50)',
      descriptionAr: 'لأعضاء الذهب: خصم 20٪ على الطلبات فوق 100 د.إ (حتى 50 د.إ)',
    },
    {
      code: 'APEX5',
      type: 'fixed',
      value: 5,
      minOrder: 30,
      maxDiscount: null,
      expiresAt: inDays(30),
      orderTypes: ['pickup', 'delivery'],
      descriptionEn: 'AED 5 off pickup & delivery over AED 30',
      descriptionAr: 'خصم 5 د.إ على الاستلام والتوصيل فوق 30 د.إ',
    },
    {
      code: 'SUMMER20',
      type: 'percent',
      value: 20,
      minOrder: 60,
      maxDiscount: 40,
      expiresAt: inDays(-12),
      orderTypes: null,
      descriptionEn: 'Summer special — 20% off',
      descriptionAr: 'عرض الصيف — خصم 20٪',
    },
  ]
}

// prettier-ignore
export const ZONES: DeliveryZone[] = [
  { id: 'downtown', nameEn: 'Downtown Dubai', nameAr: 'وسط مدينة دبي', fee: 7, minOrder: 40, freeDeliveryOver: 150, etaMinutes: [25, 35], branchId: 'br_dxb01' },
  { id: 'business-bay', nameEn: 'Business Bay', nameAr: 'الخليج التجاري', fee: 7, minOrder: 50, freeDeliveryOver: 150, etaMinutes: [30, 40], branchId: 'br_dxb01' },
  { id: 'difc', nameEn: 'DIFC', nameAr: 'مركز دبي المالي العالمي', fee: 9, minOrder: 50, freeDeliveryOver: 200, etaMinutes: [30, 45], branchId: 'br_dxb01' },
  { id: 'city-walk', nameEn: 'City Walk & Jumeirah', nameAr: 'سيتي ووك والجميرا', fee: 12, minOrder: 60, freeDeliveryOver: null, etaMinutes: [35, 50], branchId: 'br_dxb01' },
  { id: 'marina', nameEn: 'Dubai Marina', nameAr: 'دبي مارينا', fee: 7, minOrder: 40, freeDeliveryOver: 150, etaMinutes: [25, 35], branchId: 'br_mar02' },
  { id: 'jlt', nameEn: 'Jumeirah Lake Towers', nameAr: 'أبراج بحيرات جميرا', fee: 9, minOrder: 50, freeDeliveryOver: 200, etaMinutes: [30, 40], branchId: 'br_mar02' },
  { id: 'jbr', nameEn: 'JBR', nameAr: 'جي بي آر', fee: 7, minOrder: 40, freeDeliveryOver: 150, etaMinutes: [20, 30], branchId: 'br_jbr03' },
  { id: 'al-barsha', nameEn: 'Al Barsha', nameAr: 'البرشاء', fee: 14, minOrder: 75, freeDeliveryOver: null, etaMinutes: [40, 55], branchId: 'br_mar02' },
]

/** Short, stable, hard-to-guess suffix for QR tokens. */
function tokenSuffix(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36).slice(0, 5).padStart(5, '0')
}

export function tableToken(branchCode: string, number: number) {
  const code = branchCode.toLowerCase().replace(/-/g, '')
  return `${code}-t${number}-${tokenSuffix(`${code}:${number}:apex`)}`
}

export const toPublicBranch = (b: Branch): PublicBranch => ({
  id: b.id,
  nameEn: b.nameEn,
  nameAr: b.nameAr,
  address: b.address,
  phone: b.phone,
})

/* ─── Seed ──────────────────────────────────────────────────────────────── */

interface SeedInput {
  now: number
  branches: Branch[]
  items: MenuItem[]
  /** Pricing, plus the opening hours that every seeded order must fall within */
  settings: PricingSettings & { openingHours: readonly DayHours[] }
}

interface PastOrderSpec {
  daysAgo: number
  orderType: OrderType
  lines: PlaceOrderLine[]
  payment: PaymentMethod
  promo?: string
  rating?: Omit<OrderRating, 'createdAt'>
}

const line = (
  itemId: string,
  quantity = 1,
  sizeId: string | null = null,
  modifiers: Record<string, string[]> = {},
  note = '',
): PlaceOrderLine => ({ itemId, sizeId, modifiers, quantity, note })

export function createShop({ now, branches, items, settings }: SeedInput): {
  shop: ShopDb
  orders: Order[]
  areas: AreaRecord[]
} {
  const promos = createPromos(now)

  const areas: AreaRecord[] = []
  const tables: TableRecord[] = branches
    .filter((b) => b.status === 'active')
    .flatMap((b) => {
      const seats = Array.from({ length: b.tablesCount }, (_, i) => [2, 2, 4, 4, 4, 6][i % 6]!)
      const floor = createFloor(b, seats)
      areas.push(...floor.areas)
      const code = b.code.toLowerCase().replace(/-/g, '')
      return seats.map((count, i) => ({
        id: `tbl_${code}_${i + 1}`,
        token: tableToken(b.code, i + 1),
        number: i + 1,
        seats: count,
        branchId: b.id,
        ...floor.layouts[i]!,
        session: null,
        lastRequests: {},
        needsCleaning: false,
        reservation: null,
      }))
    })

  const customers: Customer[] = [
    {
      id: 'cus_layla',
      name: 'Layla Haddad',
      phone: '+971501234567',
      email: 'layla.haddad@example.com',
      language: 'en',
      createdAt: new Date(now - 420 * DAY).toISOString(),
      points: 0,
      lifetimePoints: 0,
      tier: 'silver',
    },
    {
      id: 'cus_omar',
      name: 'عمر خليل',
      phone: '+971559876543',
      email: '',
      language: 'ar',
      createdAt: new Date(now - 95 * DAY).toISOString(),
      points: 0,
      lifetimePoints: 0,
      tier: 'silver',
    },
  ]

  const addresses: Record<string, Address[]> = {
    cus_layla: [
      {
        id: 'adr_l1',
        label: 'home',
        zoneId: 'downtown',
        building: 'Boulevard Heights, Tower 1',
        apartment: '2304',
        street: 'Sheikh Mohammed bin Rashid Blvd',
        landmark: 'Opposite Dubai Opera',
        lat: 25.1951,
        lng: 55.2742,
        isDefault: true,
      },
      {
        id: 'adr_l2',
        label: 'work',
        zoneId: 'difc',
        building: 'Gate Village 5',
        apartment: 'Office 301',
        street: 'DIFC',
        landmark: 'Next to the Gate',
        lat: 25.2124,
        lng: 55.2817,
        isDefault: false,
      },
    ],
    cus_omar: [
      {
        id: 'adr_o1',
        label: 'home',
        zoneId: 'marina',
        building: 'Marina Gate 2',
        apartment: '1807',
        street: 'Marina Walk',
        landmark: '',
        lat: 25.0866,
        lng: 55.1469,
        isDefault: true,
      },
    ],
  }

  const orders: Order[] = []
  const loyalty: Record<string, LoyaltyTransaction[]> = { cus_layla: [], cus_omar: [] }
  let nextNumber = 1001

  const addPoints = (customerId: string, tx: Omit<LoyaltyTransaction, 'id'>) => {
    loyalty[customerId]!.unshift({
      id: `ltx_${customerId}_${loyalty[customerId]!.length + 1}`,
      ...tx,
    })
    const c = customers.find((x) => x.id === customerId)!
    c.points += tx.points
    if (tx.points > 0) c.lifetimePoints += tx.points
  }

  /** Lunch or dinner on that day, inside its opening hours */
  const mealTime = (daysAgo: number) => {
    const service = serviceOn(settings.openingHours, now, -daysAgo)
    if (!service) return new Date(now - daysAgo * DAY)
    return new Date(daysAgo % 2 ? service.close - 4 * 60 * MIN : service.open + (5 * 60 + 25) * MIN)
  }

  /** A finished web order: every step reached, paid, and handed over. */
  const pastOrder = (customer: Customer, spec: PastOrderSpec) => {
    const createdAt = mealTime(spec.daysAgo)
    const address =
      spec.orderType === 'delivery'
        ? (addresses[customer.id]!.find((a) => a.isDefault) ?? null)
        : null
    const zone = address ? (ZONES.find((z) => z.id === address.zoneId) ?? null) : null
    const branchId = zone?.branchId ?? 'br_dxb01'
    const promo = spec.promo ? (promos.find((p) => p.code === spec.promo) ?? null) : null
    const number = String(nextNumber++)
    const { order } = createStorefrontOrder({
      id: `ord_${customer.id.slice(4)}_${spec.daysAgo}`,
      number,
      now: createdAt,
      menu: items,
      settings,
      branchId,
      orderType: spec.orderType,
      table: null,
      lines: spec.lines,
      promo,
      zone,
      scheduledFor: null,
      address: address
        ? {
            zoneId: address.zoneId,
            building: address.building,
            apartment: address.apartment,
            street: address.street,
            landmark: address.landmark,
            lat: address.lat,
            lng: address.lng,
            label: address.label,
          }
        : null,
      contact: { name: customer.name, phone: customer.phone },
      customerId: customer.id,
      paymentMethod: spec.payment,
      cardLast4: spec.payment === 'online' ? '4242' : null,
      kitchenNote: '',
      checkAvailability: false,
    })
    completeOrder(order, createdAt, settings)
    const points = Math.floor(order.totals.total)
    order.pointsEarned = points
    order.rating = spec.rating
      ? { ...spec.rating, createdAt: new Date(createdAt.getTime() + 2 * 60 * MIN).toISOString() }
      : null
    orders.push(order)
    addPoints(customer.id, {
      type: 'earned',
      points,
      orderNumber: number,
      descriptionEn: `Order ${number}`,
      descriptionAr: `الطلب ${number}`,
      createdAt: createdAt.toISOString(),
    })
  }

  const [layla, omar] = customers as [Customer, Customer]
  addPoints(layla.id, {
    type: 'bonus',
    points: 100,
    orderNumber: null,
    descriptionEn: 'Welcome bonus',
    descriptionAr: 'مكافأة الترحيب',
    createdAt: layla.createdAt,
  })
  addPoints(omar.id, {
    type: 'bonus',
    points: 100,
    orderNumber: null,
    descriptionEn: 'Welcome bonus',
    descriptionAr: 'مكافأة الترحيب',
    createdAt: omar.createdAt,
  })

  const laylaOrders: PastOrderSpec[] = [
    {
      daysAgo: 60,
      orderType: 'delivery',
      payment: 'online',
      lines: [
        line('mixed-grill-platter', 1, null, { dips: ['toum', 'hummus'] }),
        line('mezze-platter', 1, 'for-4'),
        line('virgin-mojito', 3, 'large', { flavour: ['classic'] }),
      ],
      rating: { food: 5, service: 5, comment: 'Perfect for our family dinner.' },
    },
    {
      daysAgo: 41,
      orderType: 'delivery',
      payment: 'online',
      promo: 'FAMILY25',
      lines: [
        line('ribeye-steak', 2, null, {
          doneness: ['medium-rare'],
          sauce: ['peppercorn'],
          side: ['fries'],
        }),
        line('caesar-salad', 1, null, { protein: ['chicken'] }),
        line('chocolate-fudge-cake', 2),
      ],
    },
    {
      daysAgo: 23,
      orderType: 'pickup',
      payment: 'card',
      lines: [
        line('smash-burger', 2, 'double', { bread: ['brioche'], extras: ['beef-bacon'] }),
        line('truffle-fries', 1, 'large'),
        line('iced-latte', 2, 'medium', { milk: ['oat'] }),
      ],
      rating: { food: 4, service: 5, comment: '' },
    },
    {
      daysAgo: 12,
      orderType: 'delivery',
      payment: 'cash',
      lines: [
        line('prawn-linguine', 1),
        line('rainbow-buddha-bowl', 1, null, { protein: ['salmon'] }),
        line('tiramisu', 1),
      ],
    },
    {
      daysAgo: 5,
      orderType: 'delivery',
      payment: 'online',
      lines: [
        line('shish-tawook', 2, null, { spice: ['medium'], dips: ['toum'] }),
        line('mezze-platter', 1, 'for-2'),
        line('iced-lemon-tea', 2, 'regular', { sweetness: ['less'] }),
      ],
    },
    {
      daysAgo: 2,
      orderType: 'pickup',
      payment: 'online',
      lines: [
        line('iced-latte', 1, 'large', { milk: ['oat'], extras: ['shot'] }),
        line('avocado-egg-toast', 1, null, { eggs: ['poached'] }),
      ],
    },
  ]
  const omarOrders: PastOrderSpec[] = [
    {
      daysAgo: 30,
      orderType: 'delivery',
      payment: 'cash',
      lines: [
        line('shawarma-wrap', 3, null, { spice: ['hot'] }),
        line('loaded-fries', 1),
        line('virgin-mojito', 2, 'regular', { flavour: ['passion-fruit'] }),
      ],
      rating: { food: 4, service: 3, comment: 'سريع ولذيذ، لكن البطاطس كانت باردة قليلاً.' },
    },
    {
      daysAgo: 14,
      orderType: 'pickup',
      payment: 'card',
      lines: [
        line('spicy-wings', 1, '12pc', { sauce: ['buffalo'], spice: ['hot'] }),
        line('burger-meal', 2, null, {
          bread: ['potato'],
          'combo-side': ['fries'],
          'combo-drink': ['soft-drink'],
        }),
      ],
    },
    {
      daysAgo: 3,
      orderType: 'delivery',
      payment: 'online',
      promo: 'APEX5',
      lines: [
        line('veggie-pizza', 1, 'large', { crust: ['thin'] }),
        line('caesar-salad', 1),
        line('fudge-brownie', 2, null, { scoop: ['vanilla'] }),
      ],
    },
  ]
  laylaOrders.forEach((o) => pastOrder(layla, o))
  omarOrders.forEach((o) => pastOrder(omar, o))

  addPoints(layla.id, {
    type: 'redeemed',
    points: -200,
    orderNumber:
      orders.find(
        (o) => o.customer?.id === layla.id && o.createdAt > new Date(now - 13 * DAY).toISOString(),
      )?.number ?? null,
    descriptionEn: 'Redeemed for AED 20 off',
    descriptionAr: 'استبدال مقابل خصم 20 د.إ',
    createdAt: new Date(now - 12 * DAY).toISOString(),
  })
  addPoints(layla.id, {
    type: 'bonus',
    points: 250,
    orderNumber: null,
    descriptionEn: 'Birthday treat',
    descriptionAr: 'هدية عيد الميلاد',
    createdAt: new Date(now - 35 * DAY).toISOString(),
  })
  for (const c of customers) c.tier = c.lifetimePoints >= 1000 ? 'gold' : 'silver'

  // An open table session (Downtown, table 12) with one QR round already served — the running bill.
  // Only while the restaurant is open (and has been for 10 minutes): a closed restaurant has no
  // guests at its tables.
  const dxb = branches.find((b) => b.code === 'DXB-01')!
  const table12 = tables.find((t) => t.branchId === dxb.id && t.number === 12)!
  const service = serviceAt(settings.openingHours, now)
  if (service && now - service.open >= 10 * MIN) {
    const roundAt = new Date(Math.max(now - 35 * MIN, service.open + 5 * MIN))
    orders.push(
      openQrRound({
        table: table12,
        roundAt,
        id: 'ord_table12_round1',
        sessionId: 'ses_table12',
        number: String(nextNumber++),
        items,
        settings,
      }),
    )
  }

  orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const shop: ShopDb = {
    promos,
    zones: ZONES,
    tables,
    customers,
    addresses,
    loyalty,
    coupons: { cus_layla: ['GOLD20', 'FAMILY25'], cus_omar: ['APEX5', 'FAMILY25'] },
    otps: [],
    rating: { average: 4.7, count: 2318 },
    nextOrderNumber: nextNumber,
  }
  return { shop, orders, areas }
}

/** Marks a seeded storefront order as fully prepared, handed over and paid. */
function completeOrder(order: Order, createdAt: Date, settings: PricingSettings) {
  const t = (s: number) => new Date(createdAt.getTime() + s * 1000).toISOString()
  for (const item of order.items) {
    item.kitchenStatus = 'served'
    item.startedAt = t(ITEM_TIMELINE.preparing)
    item.readyAt = t(ITEM_TIMELINE.ready)
    item.servedAt = t(
      order.fulfilment === 'delivery'
        ? HANDOVER_TIMELINE.outForDelivery
        : HANDOVER_TIMELINE.pickedUp,
    )
  }
  if (order.fulfilment === 'pickup') order.pickedUpAt = t(HANDOVER_TIMELINE.pickedUp)
  if (order.delivery) {
    order.delivery = {
      status: 'delivered',
      driverId: 'drv_dxb01_1',
      driverName: 'Imran Qureshi',
      assignedAt: t(HANDOVER_TIMELINE.outForDelivery - 10),
      outAt: t(HANDOVER_TIMELINE.outForDelivery),
      deliveredAt: t(HANDOVER_TIMELINE.delivered),
    }
  }
  if (order.totals.due > 0) {
    order.payments.push({
      id: `pay_${order.id}`,
      method: order.customerPayment === 'card' ? 'card' : 'cash',
      amount: order.totals.due,
      tip: 0,
      tendered: order.totals.due,
      changeGiven: 0,
      cardLast4: null,
      reference: null,
      splitLabel: null,
      items: null,
      createdAt: order.delivery?.deliveredAt ?? order.pickedUpAt ?? order.createdAt,
      by: { id: 'customer', name: 'Customer' },
      shiftId: null,
      offline: false,
    })
  }
  finalizeOrder(order, settings, createdAt)
  order.paidAt = order.payments.at(-1)?.createdAt ?? order.createdAt
  order.autopilot = false
}

/**
 * Seats guests at a table through its QR menu: one round already served, the bill still open.
 * The seed opens Downtown table 12 like this; so does the "Start a live service now" demo action.
 */
export function openQrRound({
  table,
  roundAt,
  id,
  sessionId,
  number,
  items,
  settings,
}: {
  table: TableRecord
  roundAt: Date
  id: string
  sessionId: string
  number: string
  items: MenuItem[]
  settings: PricingSettings
}): Order {
  const { order } = createStorefrontOrder({
    id,
    number,
    now: roundAt,
    menu: items,
    settings,
    branchId: table.branchId,
    orderType: 'dineIn',
    table: { id: table.id, number: table.number },
    lines: [
      line('mezze-platter', 1, 'for-2', { dips: ['hummus'] }),
      line('virgin-mojito', 2, 'regular', { flavour: ['classic'] }),
    ],
    promo: null,
    zone: null,
    scheduledFor: null,
    address: null,
    contact: { name: '', phone: '' },
    customerId: null,
    paymentMethod: 'cash',
    cardLast4: null,
    kitchenNote: '',
    checkAvailability: false,
  })
  const after = (seconds: number) => new Date(roundAt.getTime() + seconds * 1000).toISOString()
  for (const item of order.items) {
    item.kitchenStatus = 'served'
    item.startedAt = after(ITEM_TIMELINE.preparing)
    item.readyAt = after(ITEM_TIMELINE.ready)
    item.servedAt = after(ITEM_TIMELINE.served)
  }
  order.guests = 2
  table.session = {
    id: sessionId,
    openedAt: roundAt.toISOString(),
    orderIds: [order.id],
    billRequestedAt: null,
    mergedTableIds: [],
  }
  return order
}
