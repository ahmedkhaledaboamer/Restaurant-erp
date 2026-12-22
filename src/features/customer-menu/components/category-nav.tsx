import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { sectionDomId } from '../hooks/use-scroll-spy'
import type { MenuCategory } from '../schemas/menu.schema'

interface CategoryNavProps {
  categories: MenuCategory[]
  activeId: string | undefined
  onSelect: (id: string) => void
}

/** Sticky category tabs: highlight follows the scroll, a tap jumps to the section. */
export function CategoryNav({ categories, activeId, onSelect }: CategoryNavProps) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const scroller = useRef<HTMLDivElement>(null)

  // Keep the active tab visible (manual horizontal scroll: works in RTL and never
  // interrupts the page's own smooth scroll)
  useEffect(() => {
    const container = scroller.current
    const tab = container?.querySelector<HTMLElement>(`[data-category="${activeId}"]`)
    if (!container || !tab) return
    const c = container.getBoundingClientRect()
    const r = tab.getBoundingClientRect()
    const delta = r.left + r.width / 2 - (c.left + c.width / 2)
    if (Math.abs(delta) > 4) container.scrollBy({ left: delta, behavior: 'smooth' })
  }, [activeId])

  return (
    <nav
      aria-label={t('shop.menu.categories')}
      className="sticky top-14 z-30 -mx-4 border-b border-border/60 bg-background/90 backdrop-blur-xl lg:mx-0"
    >
      <div ref={scroller} className="scrollbar-none flex gap-1 overflow-x-auto px-4 py-2 lg:px-0">
        {categories.map((c) => {
          const active = c.id === activeId
          return (
            <a
              key={c.id}
              href={`#${sectionDomId(c.id)}`}
              data-category={c.id}
              aria-current={active ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault()
                onSelect(c.id)
              }}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                active
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              {localized(c)}
            </a>
          )
        })}
      </div>
    </nav>
  )
}
