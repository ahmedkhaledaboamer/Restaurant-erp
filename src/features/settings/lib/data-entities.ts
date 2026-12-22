import { z } from 'zod'
import type { PermissionCheck } from '@/hooks/use-permission'
import { crmApi, inventoryApi, menuAdminApi, suppliersApi } from '@/services/api'
import type { DataEntity } from '../schemas/system-config.schema'

export interface DataField {
  key: string
  /** Other header spellings matched automatically */
  aliases?: string[]
  required?: boolean
  /** Validates one cell (already trimmed); an i18n key on failure */
  schema: z.ZodType<unknown>
}

export interface DataEntityDef {
  entity: DataEntity
  /** Field that matches existing records (update instead of create) */
  keyField: string
  fields: DataField[]
  /** Who may export (the list endpoints' own permission) */
  exportPermission: PermissionCheck
  /** Every record as flat rows keyed by field */
  fetchAll: () => Promise<Record<string, string | number | null>[]>
}

const text = (max: number, required = true) =>
  required
    ? z.string().min(1, 'validation.required').max(max, 'validation.maxChars200')
    : z.string().max(max, 'validation.maxChars200')
const amount = z
  .string()
  .min(1, 'validation.required')
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v.replace(',', '.')), 'validation.number')
const optionalAmount = z
  .string()
  .refine((v) => v === '' || /^\d+(\.\d{1,3})?$/.test(v.replace(',', '.')), 'validation.number')
const integer = z.string().refine((v) => v === '' || /^\d+$/.test(v), 'validation.integer')
const uaePhone = z
  .string()
  .refine((v) => /^\+971\d{8,9}$/.test(v.replace(/[\s-]/g, '')), 'validation.uaePhone')
const email = z
  .string()
  .refine((v) => v === '' || z.string().email().safeParse(v).success, 'validation.email')

const ALL = { page: 1, pageSize: 10_000 }

export const DATA_DEFS: Record<DataEntity, DataEntityDef> = {
  menuItems: {
    entity: 'menuItems',
    keyField: 'code',
    exportPermission: 'menu.view',
    fields: [
      { key: 'code', aliases: ['item code', 'pos code'], required: true, schema: text(12) },
      {
        key: 'nameEn',
        aliases: ['name', 'name en', 'english name'],
        required: true,
        schema: text(60),
      },
      {
        key: 'nameAr',
        aliases: ['name ar', 'arabic name', 'الاسم'],
        required: true,
        schema: text(60),
      },
      { key: 'price', aliases: ['price aed', 'dine in price'], required: true, schema: amount },
      { key: 'deliveryPrice', aliases: ['delivery price'], schema: optionalAmount },
      { key: 'calories', aliases: ['kcal'], schema: integer },
    ],
    fetchAll: async () =>
      (await menuAdminApi.items(ALL)).data.map((i) => ({
        code: i.code,
        nameEn: i.nameEn,
        nameAr: i.nameAr,
        price: i.price,
        deliveryPrice: i.deliveryPrice,
        calories: i.calories,
      })),
  },
  ingredients: {
    entity: 'ingredients',
    keyField: 'sku',
    exportPermission: 'inventory.view',
    fields: [
      { key: 'sku', aliases: ['code', 'item code'], required: true, schema: text(20) },
      { key: 'nameEn', aliases: ['name', 'name en'], required: true, schema: text(80) },
      { key: 'nameAr', aliases: ['name ar', 'arabic name'], required: true, schema: text(80) },
      {
        key: 'baseUnit',
        aliases: ['unit', 'stock unit'],
        required: true,
        schema: z.enum(['g', 'ml', 'piece'], { errorMap: () => ({ message: 'validation.unit' }) }),
      },
      { key: 'avgCost', aliases: ['cost', 'unit cost'], schema: optionalAmount },
      { key: 'minStock', aliases: ['reorder level', 'min stock'], schema: optionalAmount },
    ],
    fetchAll: async () =>
      (await inventoryApi.stock(ALL, undefined)).data.map((i) => ({
        sku: i.sku,
        nameEn: i.nameEn,
        nameAr: i.nameAr,
        baseUnit: i.baseUnit,
        avgCost: i.avgCost,
        minStock: i.minStock,
        onHand: i.onHand,
      })),
  },
  customers: {
    entity: 'customers',
    keyField: 'phone',
    exportPermission: ['customers.view', 'loyalty.view'],
    fields: [
      { key: 'phone', aliases: ['mobile', 'phone number'], required: true, schema: uaePhone },
      { key: 'name', aliases: ['customer', 'full name'], required: true, schema: text(60) },
      { key: 'email', aliases: ['e-mail'], schema: email },
      {
        key: 'birthday',
        aliases: ['dob'],
        schema: z
          .string()
          .refine(
            (v) => v === '' || /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v),
            'validation.birthday',
          ),
      },
    ],
    fetchAll: async () =>
      (await crmApi.customers(ALL)).data.map((c) => ({
        phone: c.phone,
        name: c.name,
        email: c.email,
        birthday: c.birthday,
        visits: c.visits,
        totalSpent: c.totalSpent,
        points: c.points,
      })),
  },
  suppliers: {
    entity: 'suppliers',
    keyField: 'trn',
    exportPermission: ['suppliers.view', 'purchasing.view'],
    fields: [
      {
        key: 'trn',
        aliases: ['tax registration number', 'vat number'],
        required: true,
        schema: z.string().refine((v) => /^\d{15}$/.test(v), 'validation.trn'),
      },
      { key: 'nameEn', aliases: ['name', 'supplier'], required: true, schema: text(80) },
      { key: 'nameAr', aliases: ['name ar', 'arabic name'], required: true, schema: text(80) },
      { key: 'phone', aliases: ['mobile'], required: true, schema: uaePhone },
      { key: 'email', aliases: ['e-mail'], schema: email },
      { key: 'contactName', aliases: ['contact'], schema: text(60, false) },
    ],
    fetchAll: async () =>
      (await suppliersApi.list(ALL)).data.map((s) => ({
        trn: s.trn,
        nameEn: s.nameEn,
        nameAr: s.nameAr,
        phone: s.phone,
        email: s.email,
        contactName: s.contactName,
        balance: s.balance,
      })),
  },
}

export interface RowCheck {
  row: Record<string, string>
  /** field → i18n key */
  errors: Record<string, string>
}

/** Validates mapped rows: required fields, formats and duplicate keys inside the file. */
export function validateRows(def: DataEntityDef, rows: Record<string, string>[]): RowCheck[] {
  const seen = new Set<string>()
  return rows.map((row) => {
    const errors: Record<string, string> = {}
    for (const field of def.fields) {
      const value = row[field.key] ?? ''
      if (value === '') {
        if (field.required) errors[field.key] = 'validation.required'
        continue
      }
      const result = field.schema.safeParse(value)
      if (!result.success)
        errors[field.key] = result.error.issues[0]?.message ?? 'validation.invalid'
    }
    const key = (row[def.keyField] ?? '').toLowerCase()
    if (key && seen.has(key)) errors[def.keyField] ??= 'validation.duplicateInFile'
    if (key) seen.add(key)
    return { row, errors }
  })
}
