import type { OpeningHours } from '@/features/settings/schemas/settings.schema'

/* ─── Vocabularies ──────────────────────────────────────────────────────── */

export const ALLERGENS = ['gluten', 'dairy', 'nuts', 'eggs', 'seafood', 'soy'] as const
export type Allergen = (typeof ALLERGENS)[number]

export const DIETARY_TAGS = [
  'vegetarian',
  'vegan',
  'spicy',
  'glutenFree',
  'new',
  'bestSeller',
  'chefsPick',
] as const
export type DietaryTag = (typeof DIETARY_TAGS)[number]

export const ORDER_TYPES = ['dineIn', 'pickup', 'delivery'] as const
export type OrderType = (typeof ORDER_TYPES)[number]

export const MENU_SORTS = ['popular', 'priceAsc', 'priceDesc', 'newest'] as const
export type MenuSort = (typeof MENU_SORTS)[number]

/* ─── Menu ──────────────────────────────────────────────────────────────── */

export interface MenuImage {
  /** Largest rendition (used for the details gallery) */
  src: string
  /** `srcset` with 400w / 800w renditions for responsive cards */
  srcSet: string
  /** Tiny inline preview shown (blurred) while the photo loads */
  blurDataUrl: string
}

/** Daily window in Asia/Dubai local time ("07:00" → "11:30"). */
export interface TimeWindow {
  from: string
  to: string
}

export interface ItemSize {
  id: string
  nameEn: string
  nameAr: string
  /** Absolute price for this size (dine-in / pickup) */
  price: number
  /** Absolute price for this size on delivery orders */
  deliveryPrice: number
  calories: number
}

export interface ModifierOption {
  id: string
  nameEn: string
  nameAr: string
  /** Added to the unit price (0 = free choice) */
  price: number
  calories: number
  isAvailable: boolean
}

export interface ModifierGroup {
  id: string
  nameEn: string
  nameAr: string
  /** Minimum choices (≥1 means required) */
  min: number
  /** Maximum choices (1 = single choice / radio) */
  max: number
  options: ModifierOption[]
}

/** Kitchen station that prepares an item (routes it to the right KDS screen and KOT). */
export type KitchenStation = 'grill' | 'cold' | 'drinks' | 'desserts'

export interface MenuItem {
  id: string
  /** Short code cashiers type in the POS search (e.g. "401") */
  code: string
  categoryId: string
  station: KitchenStation
  nameEn: string
  nameAr: string
  descriptionEn: string
  descriptionAr: string
  images: MenuImage[]
  /** Dine-in / pickup price (the smallest size when the item has sizes) */
  price: number
  /** Delivery price (usually a little higher to cover aggregator costs) */
  deliveryPrice: number
  calories: number
  allergens: Allergen[]
  tags: DietaryTag[]
  prepMinutes: number
  /** False = sold out today */
  isAvailable: boolean
  /** Null = whenever the restaurant is open */
  availability: TimeWindow | null
  sizes: ItemSize[]
  modifierGroups: ModifierGroup[]
  /** Orders in the last 30 days — drives "Popular" sorting and best sellers */
  popularity: number
  createdAt: string
  isCombo: boolean
}

export interface MenuCategory {
  id: string
  nameEn: string
  nameAr: string
  /** Shown in the category tab, e.g. "07:00–11:30" for breakfast */
  availability: TimeWindow | null
}

export type OfferKind = 'combo' | 'promo' | 'delivery'

export interface Offer {
  id: string
  kind: OfferKind
  titleEn: string
  titleAr: string
  subtitleEn: string
  subtitleAr: string
  image: MenuImage | null
  /** Combo offers open this item */
  itemId: string | null
  /** Promo offers reveal this code */
  promoCode: string | null
}

export interface PublicBranch {
  id: string
  nameEn: string
  nameAr: string
  address: string
  phone: string
}

export interface PublicRestaurant {
  nameEn: string
  nameAr: string
  logoUrl: string | null
  cover: MenuImage
  phone: string
  address: string
  rating: number
  reviewsCount: number
  openingHours: OpeningHours[]
  vatPercent: number
  serviceChargePercent: number
  pricesIncludeVat: boolean
  branches: PublicBranch[]
}

export interface MenuResponse {
  restaurant: PublicRestaurant
  categories: MenuCategory[]
  items: MenuItem[]
  offers: Offer[]
}

/* ─── Promotions & delivery ─────────────────────────────────────────────── */

export interface Promo {
  code: string
  type: 'percent' | 'fixed'
  /** Percent (10 = 10%) or AED amount */
  value: number
  minOrder: number
  /** Cap for percent promos; null = uncapped */
  maxDiscount: number | null
  expiresAt: string | null
  /** Null = every order type */
  orderTypes: OrderType[] | null
  descriptionEn: string
  descriptionAr: string
}

export interface DeliveryZone {
  id: string
  nameEn: string
  nameAr: string
  fee: number
  minOrder: number
  /** Delivery is free when the (discounted) subtotal reaches this amount */
  freeDeliveryOver: number | null
  etaMinutes: [number, number]
  branchId: string
}

/* ─── Dine-in tables ────────────────────────────────────────────────────── */

export interface TableRound {
  orderId: string
  number: string
  createdAt: string
  status: string
  itemCount: number
  total: number
}

export interface TableSession {
  id: string
  openedAt: string
  rounds: TableRound[]
  total: number
  billRequestedAt: string | null
}

export interface PublicTable {
  token: string
  number: number
  seats: number
  branch: PublicBranch
  session: TableSession | null
}

export type TableRequestType = 'waiter' | 'bill'

export interface TableRequestResult {
  type: TableRequestType
  createdAt: string
  cooldownSeconds: number
}
