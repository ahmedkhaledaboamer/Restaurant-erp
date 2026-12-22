import { Award, ChefHat, Flame, Leaf, Sparkles, Sprout, WheatOff } from 'lucide-react'
import type { DietaryTag } from '../schemas/menu.schema'

const ICONS = {
  vegetarian: Leaf,
  vegan: Sprout,
  spicy: Flame,
  glutenFree: WheatOff,
  new: Sparkles,
  bestSeller: Award,
  chefsPick: ChefHat,
} satisfies Record<DietaryTag, unknown>

export function TagIcon({ tag, className }: { tag: DietaryTag; className?: string }) {
  const Icon = ICONS[tag]
  return <Icon className={className} aria-hidden />
}

/** Text colour per tag (icon + label pairs; colour is never the only signal). */
export const TAG_TONE: Record<DietaryTag, string> = {
  vegetarian: 'text-success',
  vegan: 'text-success',
  spicy: 'text-destructive',
  glutenFree: 'text-info',
  new: 'text-primary',
  bestSeller: 'text-gold-text',
  chefsPick: 'text-gold-text',
}
