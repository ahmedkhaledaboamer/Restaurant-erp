/**
 * Live costing in the browser from the flat component list (`GET /recipes/components`), which
 * already carries each sub-recipe's cost per unit — so a sub-recipe is priced like an ingredient
 * instead of being exploded again.
 */
import { unitsFor } from '@/features/inventory/lib/units'
import type { MeasureUnit } from '@/features/inventory/schemas/inventory.schema'
import { type CostContext, recipeCost } from './costing'
import type { RecipeComponent, RecipeLine } from '../schemas/recipe.schema'

const PREP_PREFIX = '@prep:'

export function componentCostContext(components: RecipeComponent[]): CostContext {
  const byKey = new Map(components.map((c) => [`${c.kind}:${c.id}`, c]))
  return {
    ingredient: (id) => {
      const c = id.startsWith(PREP_PREFIX)
        ? byKey.get(`prep:${id.slice(PREP_PREFIX.length)}`)
        : byKey.get(`ingredient:${id}`)
      return c && { id, baseUnit: c.unit, avgCost: c.unitCost }
    },
    prep: (id) => {
      const c = byKey.get(`prep:${id}`)
      if (!c) return undefined
      return {
        id,
        yieldQty: 1,
        yieldUnit: c.unit,
        lines: [
          {
            id: 'unit',
            kind: 'ingredient',
            refId: `${PREP_PREFIX}${id}`,
            qty: 1,
            unit: c.unit,
            wastagePct: 0,
            note: '',
          },
        ],
      }
    },
  }
}

export const costLines = (lines: RecipeLine[], components: RecipeComponent[]) =>
  recipeCost(lines, componentCostContext(components))

/** Units a line can be entered in, from its component's stock / yield unit. */
export const lineUnits = (component: RecipeComponent | undefined): MeasureUnit[] =>
  component ? unitsFor(component.unit) : ['g', 'kg', 'ml', 'l', 'piece']

/** A sensible entry unit: kg / l for large quantities is left to the user; start in the base unit. */
export const defaultLineUnit = (component: RecipeComponent): MeasureUnit => component.unit

let seq = 0
export const newLineId = () => `ln_${Date.now().toString(36)}${(seq++).toString(36)}`
