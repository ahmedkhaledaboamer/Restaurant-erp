import { z } from 'zod'

export const TABLE_STATUSES = [
  'available',
  'occupied',
  'reserved',
  'billRequested',
  'needsCleaning',
] as const
export type TableStatus = (typeof TABLE_STATUSES)[number]

export const TABLE_SHAPES = ['round', 'square', 'rect'] as const
export type TableShape = (typeof TABLE_SHAPES)[number]

/** Floor plans are drawn on a fixed virtual canvas, scaled to the screen. */
export const FLOOR_WIDTH = 1000
export const FLOOR_HEIGHT = 640
export const GRID = 10

export const floorAreaSchema = z.object({
  id: z.string(),
  nameEn: z.string().trim().min(1, 'validation.required').max(40, 'validation.maxChars40'),
  nameAr: z.string().trim().min(1, 'validation.required').max(40, 'validation.maxChars40'),
})
export type FloorArea = z.infer<typeof floorAreaSchema>

export const floorTableSchema = z.object({
  id: z.string(),
  areaId: z.string(),
  number: z.number().int().min(1).max(999),
  seats: z.number().int().min(1).max(20),
  shape: z.enum(TABLE_SHAPES),
  x: z.number().min(0).max(FLOOR_WIDTH),
  y: z.number().min(0).max(FLOOR_HEIGHT),
  width: z.number().min(40).max(320),
  height: z.number().min(40).max(320),
  rotation: z.number().min(-180).max(180),
})
export type FloorTable = z.infer<typeof floorTableSchema>

export const floorLayoutSchema = z.object({
  branchId: z.string(),
  areas: z.array(floorAreaSchema).min(1),
  tables: z.array(floorTableSchema),
})
export type FloorLayout = z.infer<typeof floorLayoutSchema>

export interface TableCall {
  id: string
  type: 'waiter' | 'bill'
  at: string
}

/** A table on the live floor plan. */
export interface TableView extends FloorTable {
  branchId: string
  token: string
  status: TableStatus
  orderIds: string[]
  orderNumber: string | null
  guests: number
  waiter: { id: string; name: string } | null
  openedAt: string | null
  billAmount: number
  itemsReady: number
  call: TableCall | null
  reservation: { name: string; at: string; guests: number } | null
  /** Tables whose orders were merged into this one */
  mergedTableNumbers: number[]
}

export interface FloorView {
  areas: FloorArea[]
  tables: TableView[]
}

export interface MoveOrderRequest {
  toTableId: string
}

export interface MergeTablesRequest {
  /** Tables whose open orders move onto this table */
  tableIds: string[]
}

export interface SplitTableRequest {
  orderId: string
  toTableId: string
  items: { itemId: string; quantity: number }[]
}
