/** Suppliers and purchasing: reorder, POs, goods receipts, invoices, payments, returns. */
import { http, HttpResponse } from 'msw'
import type { z } from 'zod'
import { roundQty, convertQty } from '@/features/inventory/lib/units'
import { poTotals, priceChangePct } from '@/features/purchasing/lib/po-totals'
import {
  grnFormSchema,
  invoiceFormSchema,
  paymentFormSchema,
  poFormSchema,
  returnFormSchema,
  type GoodsReceipt,
  type PoLine,
  type PurchaseOrder,
  type SupplierInvoice,
  type SupplierReturn,
} from '@/features/purchasing/schemas/purchasing.schema'
import {
  supplierFormSchema,
  type StatementLine,
  type Supplier,
  type SuppliedIngredient,
  type SupplierRow,
} from '@/features/suppliers/schemas/supplier.schema'
import {
  addDays,
  dubaiDate,
  homeStore,
  issueStock,
  nextId,
  nextNumber,
  onHand,
  receiveStock,
  round2,
} from '../back-office/stock'
import {
  invoiceRow,
  poRow,
  reorderSuggestions,
  supplierRows,
  syncAlertNotifications,
  userName,
} from '../back-office/views'
import { db, persist } from '../db'
import { applyListQuery, audit, diff, fail, requirePermission, simulate } from '../utils'

const api = (path: string) => `*/api${path}`

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body)
  if (result.success) return result.data
  const fieldErrors: Record<string, string> = {}
  for (const issue of result.error.issues) fieldErrors[issue.path.join('.')] ??= issue.message
  throw fail(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fieldErrors)
}

const today = () => dubaiDate(Date.now())

function findSupplier(id: string) {
  const s = db.bo.suppliers.find((x) => x.id === id)
  if (!s) throw fail(404, 'NOT_FOUND', 'Supplier not found.')
  return s
}

function findPo(id: string) {
  const po = db.bo.purchaseOrders.find((p) => p.id === id)
  if (!po) throw fail(404, 'NOT_FOUND', 'Purchase order not found.')
  return po
}

const ingredientOf = (id: string) => {
  const ing = db.bo.ingredients.find((i) => i.id === id)
  if (!ing) throw fail(422, 'VALIDATION_ERROR', 'Unknown ingredient.')
  return ing
}

function buildLines(values: z.infer<typeof poFormSchema>['lines']): PoLine[] {
  return values.map((l, i) => {
    const ing = ingredientOf(l.ingredientId)
    return {
      id: l.id || `l${i + 1}`,
      ingredientId: ing.id,
      purchaseUnit: ing.purchaseUnit,
      factor: ing.purchaseFactor,
      qty: l.qty,
      unitPrice: l.unitPrice,
      receivedQty: 0,
    }
  })
}

const needsApproval = (po: PurchaseOrder) =>
  po.total > db.bo.settings.poApprovalThreshold && !po.approvedBy

function sendMessage(po: PurchaseOrder, via: 'email' | 'whatsapp') {
  const supplier = findSupplier(po.supplierId)
  const lines = po.lines.map((l) => {
    const ing = db.bo.ingredients.find((i) => i.id === l.ingredientId)
    return `• ${ing?.nameEn ?? l.ingredientId} — ${l.qty} ${l.purchaseUnit} × AED ${l.unitPrice.toFixed(2)}`
  })
  return {
    via,
    to: via === 'email' ? supplier.email : supplier.phone,
    text: [
      `${db.profile.nameEn} — Purchase order ${po.number}`,
      `Delivery: ${po.expectedDate}`,
      ...lines,
      `Total incl. VAT: AED ${po.total.toFixed(2)}`,
    ].join('\n'),
  }
}

function markSent(po: PurchaseOrder, via: 'email' | 'whatsapp') {
  po.status = 'sent'
  po.sentAt = new Date().toISOString()
  po.sentVia = via
  po.updatedAt = po.sentAt
}

const supplierRowOf = (id: string): SupplierRow => {
  const row = supplierRows(db).find((s) => s.id === id)
  if (!row) throw fail(404, 'NOT_FOUND', 'Supplier not found.')
  return row
}

export const boPurchasingHandlers = [
  /* ─── Suppliers ───────────────────────────────────────────────────────── */

  http.get(api('/suppliers'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['suppliers.view', 'purchasing.view'])
    return HttpResponse.json(
      applyListQuery(supplierRows(db), new URL(request.url), {
        search: (s) => [s.nameEn, s.nameAr, s.contactName, s.phone, s.email, s.trn],
        filters: {
          category: { type: 'in', get: (s) => s.categories },
          terms: { type: 'in', get: (s) => s.paymentTerms },
          balance: { type: 'in', get: (s) => (s.balance > 0.004 ? 'yes' : 'no') },
          status: { type: 'in', get: (s) => (s.isActive ? 'active' : 'inactive') },
        },
        sorters: {
          name: (s) => s.nameEn,
          balance: (s) => s.balance,
          lastOrderAt: (s) => s.lastOrderAt,
          rating: (s) => s.rating,
          terms: (s) => s.paymentTerms,
        },
        defaultSort: [{ id: 'name', desc: false }],
      }),
    )
  }),

  http.get(api('/suppliers/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, ['suppliers.view', 'purchasing.view'])
    const supplier = supplierRowOf(String(params.id))
    const last = new Map<string, { price: number; date: string }>()
    for (const grn of db.bo.receipts)
      if (grn.supplierId === supplier.id)
        for (const l of grn.lines)
          last.set(l.ingredientId, { price: l.unitPrice, date: grn.receivedAt })
    const ingredients: SuppliedIngredient[] = db.bo.ingredients
      .filter((i) => i.defaultSupplierId === supplier.id || last.has(i.id))
      .map((i) => ({
        ingredientId: i.id,
        nameEn: i.nameEn,
        nameAr: i.nameAr,
        purchaseUnit: i.purchaseUnit,
        lastPrice: last.get(i.id)?.price ?? i.lastPrice,
        lastDate: last.get(i.id)?.date ?? null,
      }))
    return HttpResponse.json({ supplier, ingredients })
  }),

  http.post(api('/suppliers'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'suppliers.create')
    const values = parse(supplierFormSchema, await request.json())
    if (db.bo.suppliers.some((s) => s.trn === values.trn))
      throw fail(409, 'TRN_TAKEN', 'Another supplier has this TRN.', { trn: 'validation.trnTaken' })
    const supplier: Supplier = {
      ...values,
      id: nextId(db.bo, 'sup_'),
      createdAt: new Date().toISOString(),
    }
    db.bo.suppliers.push(supplier)
    audit(user, 'created', 'suppliers', { id: supplier.id, label: supplier.nameEn }, [
      { field: 'name', before: null, after: supplier.nameEn },
    ])
    persist()
    return HttpResponse.json(supplierRowOf(supplier.id), { status: 201 })
  }),

  http.patch(api('/suppliers/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'suppliers.edit')
    const supplier = findSupplier(String(params.id))
    const values = parse(supplierFormSchema, await request.json())
    if (db.bo.suppliers.some((s) => s.trn === values.trn && s.id !== supplier.id))
      throw fail(409, 'TRN_TAKEN', 'Another supplier has this TRN.', { trn: 'validation.trnTaken' })
    const before = { ...supplier }
    Object.assign(supplier, values)
    const changes = diff(before, supplier, [
      'nameEn',
      'nameAr',
      'contactName',
      'phone',
      'email',
      'trn',
      'paymentTerms',
      'rating',
      'isActive',
      'categories',
      'openingBalance',
    ])
    if (changes.length)
      audit(user, 'updated', 'suppliers', { id: supplier.id, label: supplier.nameEn }, changes)
    persist()
    return HttpResponse.json(supplierRowOf(supplier.id))
  }),

  http.get(api('/suppliers/:id/statement'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, ['suppliers.view', 'purchasing.view'])
    const supplier = findSupplier(String(params.id))
    const url = new URL(request.url)
    const from = url.searchParams.get('from') ?? addDays(today(), -89)
    const to = url.searchParams.get('to') ?? today()
    const entries: Omit<StatementLine, 'balance'>[] = [
      ...db.bo.invoices
        .filter((i) => i.supplierId === supplier.id)
        .map((i) => ({
          date: i.invoiceDate,
          kind: 'invoice' as const,
          reference: i.number,
          debit: i.total,
          credit: 0,
        })),
      ...db.bo.payments
        .filter((p) => p.supplierId === supplier.id)
        .map((p) => ({
          date: p.date,
          kind: 'payment' as const,
          reference: p.number,
          debit: 0,
          credit: p.amount,
        })),
      ...db.bo.returns
        .filter((r) => r.supplierId === supplier.id)
        .map((r) => ({
          date: r.date,
          kind: 'return' as const,
          reference: r.number,
          debit: 0,
          credit: r.total,
        })),
    ].sort((a, b) => a.date.localeCompare(b.date) || b.debit - a.debit)
    let balance = supplier.openingBalance
    for (const e of entries) if (e.date < from) balance += e.debit - e.credit
    const opening = round2(balance)
    const lines: StatementLine[] = [
      { date: from, kind: 'opening', reference: '', debit: 0, credit: 0, balance: opening },
    ]
    for (const e of entries) {
      if (e.date < from || e.date > to) continue
      balance += e.debit - e.credit
      lines.push({ ...e, balance: round2(balance) })
    }
    return HttpResponse.json({ from, to, opening, lines, closing: round2(balance) })
  }),

  /* ─── Reorder ─────────────────────────────────────────────────────────── */

  http.get(api('/purchasing/reorder'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'purchasing.view')
    return HttpResponse.json(reorderSuggestions(db))
  }),

  http.post(api('/purchasing/reorder/draft'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'purchasing.create')
    const { lines } = (await request.json()) as {
      lines: { ingredientId: string; qty: number; supplierId: string | null }[]
    }
    const bySupplier = new Map<string, typeof lines>()
    for (const l of lines) {
      if (!l.supplierId || l.qty <= 0) continue
      bySupplier.set(l.supplierId, [...(bySupplier.get(l.supplierId) ?? []), l])
    }
    if (!bySupplier.size)
      throw fail(422, 'VALIDATION_ERROR', 'Choose at least one line with a supplier.')
    const now = Date.now()
    const created: PurchaseOrder[] = []
    for (const [supplierId, group] of bySupplier) {
      findSupplier(supplierId)
      const poLines = group.map((l, i) => {
        const ing = ingredientOf(l.ingredientId)
        return {
          id: `l${i + 1}`,
          ingredientId: ing.id,
          purchaseUnit: ing.purchaseUnit,
          factor: ing.purchaseFactor,
          qty: l.qty,
          unitPrice: ing.lastPrice,
          receivedQty: 0,
        }
      })
      const po = newPo(supplierId, poLines, addDays(today(), 1), '', user.id, now)
      created.push(po)
      audit(user, 'created', 'purchasing', { id: po.id, label: po.number }, [
        { field: 'supplier', before: null, after: findSupplier(supplierId).nameEn },
        { field: 'total', before: null, after: po.total },
      ])
    }
    persist()
    return HttpResponse.json(
      created.map((p) => poRow(db, p)),
      { status: 201 },
    )
  }),

  /* ─── Purchase orders ─────────────────────────────────────────────────── */

  http.get(api('/purchasing/orders'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['purchasing.view', 'suppliers.view'])
    return HttpResponse.json(
      applyListQuery(
        db.bo.purchaseOrders.map((p) => poRow(db, p)),
        new URL(request.url),
        {
          search: (p) => [p.number, p.supplierNameEn, p.supplierNameAr, p.notes],
          filters: {
            status: { type: 'in', get: (p) => p.status },
            supplier: { type: 'in', get: (p) => p.supplierId },
            date: { type: 'dateRange', get: (p) => p.orderDate },
            total: { type: 'numberRange', get: (p) => p.total },
          },
          sorters: {
            number: (p) => p.number,
            orderDate: (p) => p.orderDate,
            expectedDate: (p) => p.expectedDate,
            total: (p) => p.total,
            supplier: (p) => p.supplierNameEn,
          },
          defaultSort: [{ id: 'orderDate', desc: true }],
        },
      ),
    )
  }),

  http.get(api('/purchasing/orders/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, ['purchasing.view', 'suppliers.view'])
    const po = findPo(String(params.id))
    return HttpResponse.json({
      ...poRow(db, po),
      createdByName: userName(db, po.createdBy),
      approvedByName: userName(db, po.approvedBy),
      approvalRequired: po.total > db.bo.settings.poApprovalThreshold,
      receipts: db.bo.receipts.filter((g) => g.poId === po.id),
    })
  }),

  http.post(api('/purchasing/orders'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, 'purchasing.create')
    const values = parse(poFormSchema, await request.json())
    findSupplier(values.supplierId)
    const po = newPo(
      values.supplierId,
      buildLines(values.lines),
      values.expectedDate,
      values.notes,
      user.id,
      Date.now(),
      values.storeId,
    )
    audit(user, 'created', 'purchasing', { id: po.id, label: po.number }, [
      { field: 'total', before: null, after: po.total },
    ])
    persist()
    return HttpResponse.json(poRow(db, po), { status: 201 })
  }),

  http.patch(api('/purchasing/orders/:id'), async ({ request, params }) => {
    await simulate('write')
    const user = requirePermission(request, 'purchasing.edit')
    const po = findPo(String(params.id))
    if (po.status !== 'draft') throw fail(409, 'INVALID_STATE', 'Only drafts can be edited.')
    const values = parse(poFormSchema, await request.json())
    const before = {
      total: po.total,
      lines: po.lines.length,
      expectedDate: po.expectedDate,
      supplierId: po.supplierId,
    }
    po.supplierId = findSupplier(values.supplierId).id
    po.storeId = values.storeId
    po.expectedDate = values.expectedDate
    po.notes = values.notes
    po.lines = buildLines(values.lines)
    Object.assign(po, poTotals(po.lines, po.vatRate))
    po.approvedBy = null
    po.approvedAt = null
    po.updatedAt = new Date().toISOString()
    const changes = diff(
      before,
      {
        total: po.total,
        lines: po.lines.length,
        expectedDate: po.expectedDate,
        supplierId: po.supplierId,
      },
      ['supplierId', 'expectedDate', 'lines', 'total'],
    )
    if (changes.length)
      audit(user, 'updated', 'purchasing', { id: po.id, label: po.number }, changes)
    persist()
    return HttpResponse.json(poRow(db, po))
  }),

  http.post(api('/purchasing/orders/:id/:action'), async ({ request, params }) => {
    await simulate('write')
    const action = String(params.action)
    const user = requirePermission(
      request,
      action === 'approve' || action === 'reject' ? 'purchasing.approve' : 'purchasing.edit',
    )
    const po = findPo(String(params.id))
    let message: ReturnType<typeof sendMessage> | null = null
    if (action === 'send') {
      if (po.status !== 'draft') throw fail(409, 'INVALID_STATE', 'Only drafts can be sent.')
      const { via } = (await request.json()) as { via?: 'email' | 'whatsapp' }
      po.sentVia = via === 'whatsapp' ? 'whatsapp' : 'email'
      if (needsApproval(po)) {
        po.status = 'pendingApproval'
        po.updatedAt = new Date().toISOString()
        audit(user, 'updated', 'purchasing', { id: po.id, label: po.number }, [
          { field: 'status', before: 'draft', after: 'pendingApproval' },
        ])
      } else {
        markSent(po, po.sentVia)
        message = sendMessage(po, po.sentVia)
        audit(user, 'sent', 'purchasing', { id: po.id, label: po.number }, [
          { field: 'sentVia', before: null, after: po.sentVia },
        ])
      }
    } else if (action === 'approve') {
      if (po.status !== 'pendingApproval') throw fail(409, 'INVALID_STATE', 'Nothing to approve.')
      po.approvedBy = user.id
      po.approvedAt = new Date().toISOString()
      markSent(po, po.sentVia ?? 'email')
      message = sendMessage(po, po.sentVia ?? 'email')
      audit(user, 'approved', 'purchasing', { id: po.id, label: po.number }, [
        { field: 'total', before: null, after: po.total },
      ])
    } else if (action === 'reject') {
      if (po.status !== 'pendingApproval') throw fail(409, 'INVALID_STATE', 'Nothing to reject.')
      po.status = 'draft'
      po.updatedAt = new Date().toISOString()
      audit(user, 'updated', 'purchasing', { id: po.id, label: po.number }, [
        { field: 'status', before: 'pendingApproval', after: 'draft' },
      ])
    } else if (action === 'resend') {
      if (po.status !== 'sent' && po.status !== 'partiallyReceived')
        throw fail(409, 'INVALID_STATE', 'This order has not been sent.')
      const { via } = (await request.json()) as { via?: 'email' | 'whatsapp' }
      po.sentVia = via === 'whatsapp' ? 'whatsapp' : 'email'
      message = sendMessage(po, po.sentVia)
    } else if (action === 'cancel') {
      if (po.lines.some((l) => l.receivedQty > 0) || ['received', 'cancelled'].includes(po.status))
        throw fail(409, 'INVALID_STATE', 'Received orders cannot be cancelled.')
      const before = po.status
      po.status = 'cancelled'
      po.updatedAt = new Date().toISOString()
      audit(user, 'cancelled', 'purchasing', { id: po.id, label: po.number }, [
        { field: 'status', before, after: 'cancelled' },
      ])
    } else throw fail(404, 'NOT_FOUND', 'Unknown action.')
    persist()
    return HttpResponse.json({ order: poRow(db, po), message })
  }),

  /* ─── Goods receipts ──────────────────────────────────────────────────── */

  http.get(api('/purchasing/receipts'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['purchasing.view', 'suppliers.view'])
    const rows = db.bo.receipts.map((g) => ({
      ...g,
      supplierNameEn: findSupplier(g.supplierId).nameEn,
      supplierNameAr: findSupplier(g.supplierId).nameAr,
      receivedByName: userName(db, g.receivedBy),
      priceChanges: g.lines.filter(
        (l) => l.poPrice !== null && Math.abs(l.unitPrice - l.poPrice) > 0.004,
      ).length,
      damaged: g.lines.reduce((s, l) => s + l.damagedQty, 0),
    }))
    return HttpResponse.json(
      applyListQuery(rows, new URL(request.url), {
        search: (g) => [g.number, g.poNumber, g.supplierRef, g.supplierNameEn, g.supplierNameAr],
        filters: {
          supplier: { type: 'in', get: (g) => g.supplierId },
          invoiced: { type: 'in', get: (g) => (g.invoiceId ? 'yes' : 'no') },
          date: { type: 'dateRange', get: (g) => g.receivedAt },
        },
        sorters: {
          receivedAt: (g) => g.receivedAt,
          number: (g) => g.number,
          total: (g) => g.total,
        },
        defaultSort: [{ id: 'receivedAt', desc: true }],
      }),
    )
  }),

  http.get(api('/purchasing/receipts/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, ['purchasing.view', 'suppliers.view'])
    const grn = db.bo.receipts.find((g) => g.id === params.id)
    if (!grn) throw fail(404, 'NOT_FOUND', 'Receipt not found.')
    return HttpResponse.json({ ...grn, receivedByName: userName(db, grn.receivedBy) })
  }),

  http.post(api('/purchasing/receipts'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['purchasing.edit', 'inventory.create'])
    const body = (await request.json()) as {
      poId?: string | null
      supplierId?: string
      storeId?: string
    }
    const values = parse(grnFormSchema, body)
    const po = body.poId ? findPo(body.poId) : null
    if (po && !['sent', 'partiallyReceived'].includes(po.status))
      throw fail(409, 'INVALID_STATE', 'This order is not open for receiving.')
    const supplier = findSupplier(po?.supplierId ?? body.supplierId ?? '')
    const store = db.bo.stores.find((s) => s.id === (po?.storeId ?? body.storeId))
    if (!store)
      throw fail(422, 'VALIDATION_ERROR', 'Choose a store.', { storeId: 'validation.required' })
    const lines = values.lines.filter((l) => l.receivedQty > 0)
    if (!lines.length)
      throw fail(422, 'VALIDATION_ERROR', 'Nothing received.', {
        lines: 'validation.linesRequired',
      })
    const now = Date.now()
    const grnLines: GoodsReceipt['lines'] = lines.map((l) => {
      const ing = ingredientOf(l.ingredientId)
      const poLine = po?.lines.find((x) => x.id === l.poLineId) ?? null
      return {
        poLineId: poLine?.id ?? null,
        ingredientId: ing.id,
        purchaseUnit: poLine?.purchaseUnit ?? ing.purchaseUnit,
        factor: poLine?.factor ?? ing.purchaseFactor,
        orderedQty: poLine ? Math.max(0, poLine.qty - poLine.receivedQty) : 0,
        receivedQty: l.receivedQty,
        damagedQty: l.damagedQty,
        unitPrice: l.unitPrice,
        poPrice: poLine?.unitPrice ?? null,
        expiryDate:
          l.expiryDate || (ing.shelfLifeDays ? addDays(today(), ing.shelfLifeDays) : null),
      }
    })
    const grn: GoodsReceipt = {
      id: nextId(db.bo, 'grn'),
      number: nextNumber(db.bo, 'GRN', now),
      poId: po?.id ?? null,
      poNumber: po?.number ?? null,
      supplierId: supplier.id,
      storeId: store.id,
      receivedAt: new Date(now).toISOString(),
      receivedBy: user.id,
      supplierRef: values.supplierRef,
      lines: grnLines,
      ...poTotals(
        grnLines.map((l) => ({ qty: l.receivedQty - l.damagedQty, unitPrice: l.unitPrice })),
        po?.vatRate ?? 5,
      ),
      invoiceId: null,
      note: values.note,
    }
    const priceChanges: {
      ingredientId: string
      before: number
      after: number
      pct: number | null
    }[] = []
    for (const l of grnLines) {
      const ing = ingredientOf(l.ingredientId)
      const accepted = l.receivedQty - l.damagedQty
      const previous = ing.lastPrice
      if (accepted > 0)
        receiveStock(
          db.bo,
          {
            ingredientId: ing.id,
            storeId: homeStore(db.bo, ing, store.branchId).id,
            qty: roundQty(accepted * l.factor),
            unitCost: l.unitPrice / l.factor,
            expiryDate: l.expiryDate,
            source: grn.number,
            type: 'purchase',
            updateAverage: true,
          },
          { at: now, userId: user.id, ref: { kind: 'grn', id: grn.id, label: grn.number } },
        )
      if (Math.abs(previous - l.unitPrice) > 0.004)
        priceChanges.push({
          ingredientId: ing.id,
          before: previous,
          after: l.unitPrice,
          pct: priceChangePct(previous, l.unitPrice),
        })
      ing.lastPrice = l.unitPrice
      ing.updatedAt = grn.receivedAt
      const poLine = po?.lines.find((x) => x.id === l.poLineId)
      // Damaged units are rejected at the door: they stay outstanding on the order
      if (poLine) poLine.receivedQty = roundQty(poLine.receivedQty + accepted)
    }
    if (po) {
      po.status = po.lines.every((l) => l.receivedQty >= l.qty - 1e-6)
        ? 'received'
        : 'partiallyReceived'
      po.updatedAt = grn.receivedAt
    }
    db.bo.receipts.push(grn)
    audit(user, 'received', 'purchasing', { id: grn.id, label: grn.number }, [
      { field: 'total', before: null, after: grn.total },
      ...priceChanges.map((c) => ({
        field: `price · ${ingredientOf(c.ingredientId).nameEn}`,
        before: c.before,
        after: c.after,
      })),
    ])
    syncAlertNotifications(db)
    persist()
    return HttpResponse.json({ receipt: grn, priceChanges }, { status: 201 })
  }),

  /* ─── Invoices ────────────────────────────────────────────────────────── */

  http.get(api('/purchasing/invoices'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['purchasing.view', 'suppliers.view'])
    const day = today()
    return HttpResponse.json(
      applyListQuery(
        db.bo.invoices.map((i) => invoiceRow(db, i, day)),
        new URL(request.url),
        {
          search: (i) => [i.number, i.supplierNameEn, i.supplierNameAr],
          filters: {
            status: { type: 'in', get: (i) => i.status },
            supplier: { type: 'in', get: (i) => i.supplierId },
            date: { type: 'dateRange', get: (i) => `${i.invoiceDate}T08:00:00+04:00` },
            due: { type: 'dateRange', get: (i) => `${i.dueDate}T08:00:00+04:00` },
          },
          sorters: {
            invoiceDate: (i) => i.invoiceDate,
            dueDate: (i) => i.dueDate,
            total: (i) => i.total,
            balance: (i) => i.balance,
            number: (i) => i.number,
          },
          defaultSort: [{ id: 'invoiceDate', desc: true }],
        },
      ),
    )
  }),

  http.post(api('/purchasing/invoices'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['purchasing.edit', 'purchasing.approve'])
    const values = parse(invoiceFormSchema, await request.json())
    findSupplier(values.supplierId)
    const grns = values.grnIds.map((id) => {
      const grn = db.bo.receipts.find((g) => g.id === id)
      if (!grn || grn.supplierId !== values.supplierId || grn.invoiceId)
        throw fail(422, 'VALIDATION_ERROR', 'A receipt is not available for invoicing.', {
          grnIds: 'validation.grnRequired',
        })
      return grn
    })
    if (
      db.bo.invoices.some((i) => i.supplierId === values.supplierId && i.number === values.number)
    )
      throw fail(409, 'INVOICE_EXISTS', 'This invoice number is already recorded.', {
        number: 'validation.invoiceExists',
      })
    const sum = (k: 'subtotal' | 'vat' | 'total') => round2(grns.reduce((s, g) => s + g[k], 0))
    const invoice: SupplierInvoice = {
      id: nextId(db.bo, 'inv'),
      number: values.number,
      supplierId: values.supplierId,
      grnIds: values.grnIds,
      invoiceDate: values.invoiceDate,
      dueDate: values.dueDate,
      subtotal: sum('subtotal'),
      vat: sum('vat'),
      total: sum('total'),
      paid: 0,
      createdAt: new Date().toISOString(),
    }
    for (const g of grns) g.invoiceId = invoice.id
    db.bo.invoices.push(invoice)
    audit(user, 'created', 'purchasing', { id: invoice.id, label: invoice.number }, [
      { field: 'total', before: null, after: invoice.total },
    ])
    persist()
    return HttpResponse.json(invoiceRow(db, invoice, today()), { status: 201 })
  }),

  /* ─── Payments ────────────────────────────────────────────────────────── */

  http.get(api('/purchasing/payments'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['purchasing.view', 'suppliers.view'])
    const rows = db.bo.payments.map((p) => {
      const s = findSupplier(p.supplierId)
      return { ...p, supplierNameEn: s.nameEn, supplierNameAr: s.nameAr }
    })
    return HttpResponse.json(
      applyListQuery(rows, new URL(request.url), {
        search: (p) => [p.number, p.reference, p.supplierNameEn, p.supplierNameAr],
        filters: {
          supplier: { type: 'in', get: (p) => p.supplierId },
          method: { type: 'in', get: (p) => p.method },
          date: { type: 'dateRange', get: (p) => `${p.date}T08:00:00+04:00` },
        },
        sorters: { date: (p) => p.date, amount: (p) => p.amount, number: (p) => p.number },
        defaultSort: [{ id: 'date', desc: true }],
      }),
    )
  }),

  http.post(api('/purchasing/payments'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['purchasing.edit', 'purchasing.approve'])
    const values = parse(paymentFormSchema, await request.json())
    findSupplier(values.supplierId)
    const allocations = values.allocations.filter((a) => a.amount > 0)
    allocations.forEach((a, i) => {
      const inv = db.bo.invoices.find((x) => x.id === a.invoiceId)
      if (!inv || inv.supplierId !== values.supplierId)
        throw fail(422, 'VALIDATION_ERROR', 'Unknown invoice.', {
          [`allocations.${i}.amount`]: 'validation.required',
        })
      if (a.amount > round2(inv.total - inv.paid) + 0.004)
        throw fail(422, 'VALIDATION_ERROR', 'More than the invoice balance.', {
          [`allocations.${i}.amount`]: 'validation.aboveBalance',
        })
    })
    for (const a of allocations) {
      const inv = db.bo.invoices.find((x) => x.id === a.invoiceId)!
      inv.paid = round2(inv.paid + a.amount)
    }
    const now = Date.now()
    const payment = {
      id: nextId(db.bo, 'pay'),
      number: nextNumber(db.bo, 'PAY', now),
      supplierId: values.supplierId,
      date: values.date,
      method: values.method,
      reference: values.reference,
      amount: round2(allocations.reduce((s, a) => s + a.amount, 0)),
      allocations: allocations.map((a) => ({ invoiceId: a.invoiceId, amount: round2(a.amount) })),
      createdBy: user.id,
      createdAt: new Date(now).toISOString(),
    }
    db.bo.payments.push(payment)
    audit(user, 'created', 'purchasing', { id: payment.id, label: payment.number }, [
      { field: 'amount', before: null, after: payment.amount },
      { field: 'method', before: null, after: payment.method },
    ])
    syncAlertNotifications(db)
    persist()
    return HttpResponse.json(payment, { status: 201 })
  }),

  /* ─── Returns ─────────────────────────────────────────────────────────── */

  http.get(api('/purchasing/returns'), async ({ request }) => {
    await simulate()
    requirePermission(request, ['purchasing.view', 'suppliers.view'])
    const rows = db.bo.returns.map((r) => {
      const s = findSupplier(r.supplierId)
      return { ...r, supplierNameEn: s.nameEn, supplierNameAr: s.nameAr }
    })
    return HttpResponse.json(
      applyListQuery(rows, new URL(request.url), {
        search: (r) => [r.number, r.note, r.supplierNameEn, r.supplierNameAr],
        filters: {
          supplier: { type: 'in', get: (r) => r.supplierId },
          reason: { type: 'in', get: (r) => r.reason },
          date: { type: 'dateRange', get: (r) => `${r.date}T08:00:00+04:00` },
        },
        sorters: { date: (r) => r.date, total: (r) => r.total, number: (r) => r.number },
        defaultSort: [{ id: 'date', desc: true }],
      }),
    )
  }),

  http.post(api('/purchasing/returns'), async ({ request }) => {
    await simulate('write')
    const user = requirePermission(request, ['purchasing.edit', 'inventory.adjustStock'])
    const values = parse(returnFormSchema, await request.json())
    findSupplier(values.supplierId)
    const store = db.bo.stores.find((s) => s.id === values.storeId)
    if (!store)
      throw fail(422, 'VALIDATION_ERROR', 'Choose a store.', { storeId: 'validation.required' })
    const now = Date.now()
    const lines = values.lines.map((l, i) => {
      const ing = ingredientOf(l.ingredientId)
      let qty: number
      try {
        qty = convertQty(l.qty, l.unit, ing.baseUnit)
      } catch {
        throw fail(422, 'VALIDATION_ERROR', 'Unit does not match.', {
          [`lines.${i}.unit`]: 'validation.unitMismatch',
        })
      }
      if (qty > onHand(db.bo, ing.id, [store.id]) + 1e-6)
        throw fail(422, 'VALIDATION_ERROR', 'Not enough stock in this store.', {
          [`lines.${i}.qty`]: 'validation.notEnoughStock',
        })
      return {
        ingredientId: ing.id,
        qty,
        unitCost: roundQty(ing.lastPrice / ing.purchaseFactor, 6),
      }
    })
    const ret: SupplierReturn = {
      id: nextId(db.bo, 'ret'),
      number: nextNumber(db.bo, 'RET', now),
      supplierId: values.supplierId,
      storeId: store.id,
      date: dubaiDate(now),
      reason: values.reason,
      note: values.note,
      lines,
      ...poTotals(
        lines.map((l) => ({ qty: l.qty, unitPrice: l.unitCost })),
        5,
      ),
      createdBy: user.id,
      createdAt: new Date(now).toISOString(),
    }
    for (const l of lines)
      issueStock(
        db.bo,
        {
          ingredientId: l.ingredientId,
          qty: l.qty,
          storeIds: [store.id],
          type: 'return_to_supplier',
        },
        {
          at: now,
          userId: user.id,
          ref: { kind: 'return', id: ret.id, label: ret.number },
          reason: ret.reason,
        },
      )
    db.bo.returns.push(ret)
    audit(user, 'created', 'purchasing', { id: ret.id, label: ret.number }, [
      { field: 'total', before: null, after: ret.total },
      { field: 'reason', before: null, after: ret.reason },
    ])
    persist()
    return HttpResponse.json(ret, { status: 201 })
  }),
]

function newPo(
  supplierId: string,
  lines: PoLine[],
  expectedDate: string,
  notes: string,
  userId: string,
  now: number,
  storeId?: string,
): PurchaseOrder {
  const iso = new Date(now).toISOString()
  const main = db.bo.stores.find((s) => s.kind === 'main') ?? db.bo.stores[0]!
  const store = db.bo.stores.find((s) => s.id === storeId) ?? main
  const po: PurchaseOrder = {
    id: nextId(db.bo, 'po'),
    number: nextNumber(db.bo, 'PO', now),
    supplierId,
    branchId: store.branchId,
    storeId: store.id,
    status: 'draft',
    orderDate: iso,
    expectedDate,
    lines,
    notes,
    vatRate: 5,
    ...poTotals(lines, 5),
    createdBy: userId,
    approvedBy: null,
    approvedAt: null,
    sentAt: null,
    sentVia: null,
    createdAt: iso,
    updatedAt: iso,
  }
  db.bo.purchaseOrders.push(po)
  return po
}
