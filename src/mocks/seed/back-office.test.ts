import { describe, expect, it, vi } from 'vitest'
import { recipeCost } from '@/features/recipes/lib/costing'
import { costContext, onHand } from '../back-office/stock'
import { syncSales } from '../back-office/views'
import { createSeed } from '.'

const db = createSeed(1)
const bo = db.bo

describe('back-office seed', () => {
  it('has the catalogue the spec asks for', () => {
    expect(bo.ingredients.length).toBeGreaterThanOrEqual(120)
    expect(bo.preps.length).toBeGreaterThanOrEqual(15)
    expect(bo.stores).toHaveLength(4)
    expect(bo.suppliers).toHaveLength(12)
    for (const item of db.menu.items) {
      expect(
        bo.recipes.some((r) => r.itemId === item.id),
        item.id,
      ).toBe(true)
      expect(bo.itemAdmin[item.id], item.id).toBeDefined()
    }
  })

  it('references only things that exist', () => {
    const ingredients = new Set(bo.ingredients.map((i) => i.id))
    const preps = new Set(bo.preps.map((p) => p.id))
    const lines = [
      ...bo.recipes.flatMap((r) => r.lines),
      ...bo.preps.flatMap((p) => p.lines),
      ...bo.modifierGroups.flatMap((g) => g.options.flatMap((o) => o.ingredients)),
    ]
    for (const l of lines)
      expect(l.kind === 'prep' ? preps.has(l.refId) : ingredients.has(l.refId), l.refId).toBe(true)
    const used = new Set(lines.filter((l) => l.kind === 'ingredient').map((l) => l.refId))
    expect(bo.ingredients.filter((i) => !used.has(i.id)).map((i) => i.id)).toEqual([])
    for (const m of bo.movements) expect(ingredients.has(m[2])).toBe(true)
  })

  it('keeps item modifier groups identical to the library they come from', () => {
    for (const item of db.menu.items) {
      const links = bo.itemAdmin[item.id]!.modifierLinks
      expect(links.length).toBe(item.modifierGroups.length)
      item.modifierGroups.forEach((group, i) => {
        const lib = bo.modifierGroups.find((g) => g.id === links[i]!.groupId)!
        expect(lib.key).toBe(group.id)
        expect(lib.options.map(({ ingredients: _, ...o }) => o)).toEqual(group.options)
      })
    }
  })

  it('ends with sane stock: nothing negative, forced shortages present', () => {
    expect(bo.batches.filter((b) => b.qty < -1e-6)).toEqual([])
    // Today's orders are already consumed, so the first live sync changes nothing
    const fresh = createSeed(1)
    syncSales(fresh)
    expect(fresh.bo.batches.filter((b) => b.qty < -1e-6)).toEqual([])
    expect(onHand(bo, 'hammour-fillet')).toBe(0)
    const low = bo.ingredients.filter((i) => onHand(bo, i.id) <= i.minStock)
    expect(low.length).toBeGreaterThanOrEqual(3)
    // Depends on where today falls between delivery days; a flood would mean reordering is broken
    expect(low.length).toBeLessThan(40)
  })

  it('costs every recipe at a believable food-cost percentage', () => {
    const ctx = costContext(bo)
    const pcts = db.menu.items.map((item) => {
      const recipe = bo.recipes.find((r) => r.itemId === item.id)!
      return (recipeCost(recipe.lines, ctx).total / (item.price / 1.05)) * 100
    })
    const avg = pcts.reduce((s, p) => s + p, 0) / pcts.length
    expect(avg).toBeGreaterThan(15)
    expect(avg).toBeLessThan(40)
  })

  it('has documents in every state', () => {
    const statuses = new Set(bo.purchaseOrders.map((p) => p.status))
    for (const s of [
      'draft',
      'pendingApproval',
      'sent',
      'partiallyReceived',
      'received',
      'cancelled',
    ])
      expect(statuses.has(s as never), s).toBe(true)
    expect(new Set(bo.counts.map((c) => c.status))).toEqual(
      new Set(['approved', 'submitted', 'inProgress']),
    )
    expect(new Set(bo.transfers.map((t) => t.status))).toEqual(
      new Set(['received', 'sent', 'draft']),
    )
    expect(bo.returns.length).toBeGreaterThanOrEqual(4)
    expect(bo.waste.length).toBeGreaterThan(50)
  })

  it('stays within its storage budget at any time of day', async () => {
    // Live orders are seeded relative to the clock, so measure at fixed times across a Dubai day
    // (06:30 to 22:30) rather than at whenever the test happens to run
    const sizes: number[] = []
    for (const hourUtc of [2, 6, 10, 14, 18]) {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 22, hourUtc, 30)))
      vi.resetModules()
      try {
        const { createSeed: seedAt } = await import('.')
        sizes.push(JSON.stringify(seedAt(1).bo).length)
      } finally {
        vi.useRealTimers()
      }
    }
    console.info(`back office: ${sizes.join(' / ')} chars`)
    // The whole mock DB is saved to localStorage (about 5.2M chars); this is the back office share
    expect(Math.max(...sizes)).toBeLessThan(1_300_000)
  }, 60_000)
})
