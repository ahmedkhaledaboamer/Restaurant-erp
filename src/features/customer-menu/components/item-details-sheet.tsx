import { AlertCircle, Clock, Flame, SearchX, Timer, Wheat } from 'lucide-react'
import { m } from 'framer-motion'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { FoodImage } from '@/components/storefront/food-image'
import { QuantityStepper } from '@/components/storefront/quantity-stepper'
import { ResponsiveSheet } from '@/components/storefront/responsive-sheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  lineCalories,
  type Selections,
  unitPrice,
  validateSelections,
} from '@/features/cart/lib/pricing'
import { type CartLine, lineAdded, lineEdited, selectOrderContext } from '@/features/cart/slice'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { useNow } from '@/hooks/use-now'
import { cn } from '@/lib/utils'
import { useMenu, useMenuItem } from '../api/use-menu'
import { type ItemAvailability, itemAvailability } from '../lib/availability'
import type { MenuItem, ModifierGroup } from '../schemas/menu.schema'
import { ItemTags } from './menu-item-card'
import { haptic } from '@/components/storefront/haptic'

/* ─── Route wrapper (/menu/item/$itemId) ────────────────────────────────── */

/** Opens over the menu; closing animates out, then returns to the menu URL. */
export function ItemRouteSheet({ itemId, onClosed }: { itemId: string; onClosed: () => void }) {
  const [open, setOpen] = useState(true)
  const query = useMenuItem(itemId)
  return (
    <ItemDetailsSheet
      item={query.data}
      isPending={query.isPending}
      error={query.error}
      onRetry={() => void query.refetch()}
      open={open}
      onOpenChange={setOpen}
      onExitComplete={onClosed}
    />
  )
}

/* ─── Sheet ─────────────────────────────────────────────────────────────── */

interface ItemDetailsSheetProps {
  item: MenuItem | null | undefined
  isPending?: boolean
  error?: unknown
  onRetry?: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
  onExitComplete?: () => void
  /** Editing a cart line: prefilled, and "Update" replaces that line */
  editLine?: CartLine
}

export function ItemDetailsSheet({
  item,
  isPending,
  error,
  onRetry,
  open,
  onOpenChange,
  onExitComplete,
  editLine,
}: ItemDetailsSheetProps) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const menu = useMenu()
  const now = useNow(30_000)
  useDocumentTitle(open && item ? localized(item) : null)

  const category = item ? menu.data?.categories.find((c) => c.id === item.categoryId) : undefined
  const availability = item ? itemAvailability(item, category, now) : null

  let body
  if (item && availability) {
    body = (
      <ItemDetailsForm
        key={`${item.id}:${editLine?.key ?? 'new'}`}
        item={item}
        availability={availability}
        editLine={editLine}
        onDone={() => onOpenChange(false)}
      />
    )
  } else if (isPending) {
    body = <ItemDetailsSkeleton />
  } else if (error) {
    body = <ErrorState error={error} onRetry={onRetry} compact />
  } else {
    body = (
      <EmptyState
        icon={SearchX}
        title={t('shop.item.notFoundTitle')}
        description={t('shop.item.notFoundDescription')}
        compact
      />
    )
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={onExitComplete}
      title={item ? localized(item) : t('shop.item.loading')}
      hideTitle={!item}
      size="lg"
      media={item ? <Gallery item={item} /> : undefined}
    >
      {body}
    </ResponsiveSheet>
  )
}

function ItemDetailsSkeleton() {
  return (
    <div aria-busy="true" className="-mx-5 -mt-6 sm:-mx-6">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-3 px-5 pt-5 sm:px-6">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="mt-6 h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
    </div>
  )
}

/* ─── Gallery ───────────────────────────────────────────────────────────── */

function Gallery({ item }: { item: MenuItem }) {
  const { t } = useTranslation()
  const { localized, isRtl } = useLocale()
  const [index, setIndex] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const images = item.images

  if (images.length <= 1)
    return (
      <FoodImage
        image={images[0]}
        alt={localized(item)}
        sizes="(min-width: 640px) 672px, 100vw"
        priority
        className="aspect-[4/3] w-full sm:aspect-[16/9]"
      />
    )

  const go = (i: number) => {
    const el = scroller.current
    if (!el) return
    el.scrollTo({ left: (isRtl ? -1 : 1) * i * el.clientWidth, behavior: 'smooth' })
  }

  return (
    <div className="relative">
      <div
        ref={scroller}
        className="scrollbar-none flex snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget
          setIndex(Math.round(Math.abs(el.scrollLeft) / el.clientWidth))
        }}
        aria-roledescription={t('shop.item.gallery')}
        aria-label={localized(item)}
        tabIndex={images.length > 1 ? 0 : undefined}
      >
        {images.map((image, i) => (
          <FoodImage
            key={image.src}
            image={image}
            alt={t('shop.item.photoOf', {
              name: localized(item),
              index: i + 1,
              total: images.length,
            })}
            sizes="(min-width: 640px) 672px, 100vw"
            priority={i === 0}
            className="aspect-[4/3] w-full shrink-0 snap-center sm:aspect-[16/9]"
          />
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
        {images.map((image, i) => (
          <button
            key={image.src}
            type="button"
            onClick={() => go(i)}
            className="grid size-6 place-items-center"
            aria-label={t('shop.item.showPhoto', { index: i + 1 })}
            aria-current={i === index ? 'true' : undefined}
          >
            <span
              className={cn(
                'h-2 rounded-full bg-white shadow transition-all',
                i === index ? 'w-5' : 'w-2 opacity-60',
              )}
            />
          </button>
        ))}
      </div>
    </div>
  )
}

/* ─── Form ──────────────────────────────────────────────────────────────── */

const ALLERGEN_KEYS = ['gluten', 'dairy', 'nuts', 'eggs', 'seafood', 'soy'] as const

interface ItemDetailsFormProps {
  item: MenuItem
  availability: ItemAvailability
  editLine?: CartLine
  onDone: () => void
}

function ItemDetailsForm({ item, availability, editLine, onDone }: ItemDetailsFormProps) {
  const { t } = useTranslation()
  const { localized, pick, currency, number, clock } = useLocale()
  const dispatch = useAppDispatch()
  const { orderType } = useAppSelector(selectOrderContext)
  const formId = useId()

  const [sizeId, setSizeId] = useState<string | null>(editLine?.sizeId ?? item.sizes[0]?.id ?? null)
  const [selections, setSelections] = useState<Selections>(editLine?.modifiers ?? {})
  const [note, setNote] = useState(editLine?.note ?? '')
  const [quantity, setQuantity] = useState(editLine?.quantity ?? 1)
  const [showErrors, setShowErrors] = useState(false)
  const [shake, setShake] = useState(0)

  const issues = validateSelections(item, sizeId, selections)
  const invalidGroups = new Set(issues.flatMap((i) => ('groupId' in i ? [i.groupId] : [])))
  const price = unitPrice(item, sizeId, selections, orderType)
  const total = Math.round(price * 100 * quantity) / 100
  const kcal = lineCalories(item, sizeId, selections)
  const orderable = availability.status === 'available'

  const toggle = (group: ModifierGroup, optionId: string) => {
    setSelections((current) => {
      const chosen = current[group.id] ?? []
      let next: string[]
      if (group.max === 1) next = chosen[0] === optionId && group.min === 0 ? [] : [optionId]
      else if (chosen.includes(optionId)) next = chosen.filter((id) => id !== optionId)
      else if (chosen.length < group.max) next = [...chosen, optionId]
      else next = chosen
      return { ...current, [group.id]: next }
    })
  }

  const submit = () => {
    if (!orderable) return
    if (issues.length) {
      setShowErrors(true)
      setShake((n) => n + 1)
      const first = issues[0]!
      const target = document.getElementById(
        `${formId}-${'groupId' in first ? first.groupId : 'size'}`,
      )
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    const payload = { itemId: item.id, sizeId, modifiers: selections, quantity, note }
    if (editLine) {
      dispatch(lineEdited({ key: editLine.key, line: payload }))
      toast.success(t('shop.item.updated'))
    } else {
      dispatch(lineAdded(payload))
      toast.success(t('shop.item.added', { name: localized(item) }))
    }
    haptic(12)
    onDone()
  }

  return (
    <div>
      <ItemTags tags={item.tags} max={7} className="mt-2" />
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
        {pick(item.descriptionEn, item.descriptionAr)}
      </p>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <li className="inline-flex items-center gap-1.5">
          <Flame className="size-4 text-muted-foreground" aria-hidden />
          {t('shop.item.kcal', { value: number(kcal) })}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <Timer className="size-4 text-muted-foreground" aria-hidden />
          {t('shop.item.prep', { count: item.prepMinutes })}
        </li>
      </ul>

      <div className="mt-4 rounded-xl bg-muted/60 p-3 text-sm">
        <p className="flex items-center gap-1.5 font-medium">
          <Wheat className="size-4 text-muted-foreground" aria-hidden />
          {t('shop.item.allergens')}
        </p>
        <p className="mt-1 text-muted-foreground">
          {item.allergens.length
            ? ALLERGEN_KEYS.filter((a) => item.allergens.includes(a))
                .map((a) => t(`shop.allergens.${a}`))
                .join(pick(', ', '، '))
            : t('shop.item.noAllergens')}
        </p>
      </div>

      {availability.status === 'soldOut' && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {t('shop.item.soldOutNote')}
        </p>
      )}
      {availability.status === 'later' && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-warning/10 p-3 text-sm font-medium text-warning">
          <Clock className="size-4 shrink-0" aria-hidden />
          {t('shop.item.windowNote', {
            from: clock(availability.from),
            window: `${availability.window.from}–${availability.window.to}`,
          })}
        </p>
      )}

      {item.sizes.length > 0 && (
        <fieldset id={`${formId}-size`} className="mt-6 scroll-mt-24">
          <GroupLegend title={t('shop.item.size')} required />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup">
            {item.sizes.map((size) => {
              const on = size.id === sizeId
              return (
                <button
                  key={size.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setSizeId(size.id)}
                  className={cn(
                    'flex min-h-16 flex-col items-start justify-center rounded-xl border-2 px-3 py-2 text-start transition',
                    on ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40',
                  )}
                >
                  <span className="font-medium">{pick(size.nameEn, size.nameAr)}</span>
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {currency(orderType === 'delivery' ? size.deliveryPrice : size.price)}
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {item.modifierGroups.map((group) => (
        <ModifierFieldset
          key={group.id}
          id={`${formId}-${group.id}`}
          group={group}
          chosen={selections[group.id] ?? []}
          invalid={showErrors && invalidGroups.has(group.id)}
          shakeKey={shake}
          onToggle={(optionId) => toggle(group, optionId)}
        />
      ))}

      <div className="mt-6">
        <label htmlFor={`${formId}-note`} className="text-base font-semibold">
          {t('shop.item.instructions')}
        </label>
        <textarea
          id={`${formId}-note`}
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 140))}
          rows={2}
          maxLength={140}
          placeholder={t('shop.item.instructionsPlaceholder')}
          className="mt-2 w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base placeholder:text-muted-foreground focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15"
        />
        <p className="text-end text-xs tabular-nums text-muted-foreground">{note.length}/140</p>
      </div>

      {/* Sticky action bar inside the scroll area keeps the sheet a single scroller */}
      <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 flex items-center gap-3 border-t bg-background/95 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6">
        {orderable && (
          <QuantityStepper
            value={quantity}
            onChange={setQuantity}
            label={t('shop.item.quantity')}
          />
        )}
        <Button
          size="xl"
          className="min-w-0 flex-1 justify-between gap-2 px-4 sm:px-6"
          onClick={submit}
          disabled={!orderable}
        >
          {orderable ? (
            <>
              {editLine ? (
                <span className="truncate">{t('shop.item.update')}</span>
              ) : (
                <>
                  {/* Phones under 400px: the price must stay readable, so the label shortens */}
                  <span className="truncate min-[400px]:hidden">{t('shop.item.add')}</span>
                  <span className="hidden truncate min-[400px]:inline">
                    {t('shop.item.addToCart')}
                  </span>
                </>
              )}
              <m.span
                key={total}
                initial={{ opacity: 0.4, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="tabular-nums"
              >
                {currency(total)}
              </m.span>
            </>
          ) : availability.status === 'soldOut' ? (
            t('shop.item.soldOut')
          ) : (
            t('shop.item.availableFrom', {
              time: availability.status === 'later' ? clock(availability.from) : '',
            })
          )}
        </Button>
      </div>
    </div>
  )
}

function GroupLegend({
  title,
  required,
  hint,
}: {
  title: string
  required: boolean
  hint?: string
}) {
  const { t } = useTranslation()
  return (
    <legend className="flex w-full items-center justify-between gap-3">
      <span>
        <span className="block text-base font-semibold">{title}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span
        className={cn(
          'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold',
          required ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground',
        )}
      >
        {required ? t('shop.item.required') : t('shop.item.optional')}
      </span>
    </legend>
  )
}

function ModifierFieldset({
  id,
  group,
  chosen,
  invalid,
  shakeKey,
  onToggle,
}: {
  id: string
  group: ModifierGroup
  chosen: string[]
  invalid: boolean
  shakeKey: number
  onToggle: (optionId: string) => void
}) {
  const { t } = useTranslation()
  const { pick, currency } = useLocale()
  const single = group.max === 1
  const hint =
    group.min > 0 && group.min === group.max
      ? t('shop.item.chooseExactly', { count: group.min })
      : group.min > 0
        ? t('shop.item.chooseBetween', { min: group.min, max: group.max })
        : t('shop.item.chooseUpTo', { count: group.max })
  const errorId = `${id}-error`

  return (
    <fieldset
      id={id}
      key={invalid ? `${id}-${shakeKey}` : id}
      className={cn('mt-6 scroll-mt-24 rounded-2xl', invalid && 'animate-shake')}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? errorId : undefined}
    >
      <GroupLegend title={pick(group.nameEn, group.nameAr)} required={group.min > 0} hint={hint} />
      {invalid && (
        <p id={errorId} role="alert" className="mt-1 text-sm font-medium text-destructive">
          {group.min > 0 && chosen.length < group.min
            ? t('shop.item.groupRequired', { count: group.min })
            : t('shop.item.groupInvalid')}
        </p>
      )}
      <div
        className={cn(
          'mt-3 divide-y overflow-hidden rounded-xl border',
          invalid && 'border-destructive/60',
        )}
        role={single ? 'radiogroup' : 'group'}
        aria-label={pick(group.nameEn, group.nameAr)}
      >
        {group.options.map((option) => {
          const on = chosen.includes(option.id)
          const full = !single && !on && chosen.length >= group.max
          const disabled = !option.isAvailable || full
          return (
            <button
              key={option.id}
              type="button"
              role={single ? 'radio' : 'checkbox'}
              aria-checked={on}
              disabled={disabled}
              onClick={() => onToggle(option.id)}
              className={cn(
                'flex min-h-12 w-full items-center gap-3 px-3 text-start transition hover:bg-accent/60 disabled:cursor-not-allowed disabled:opacity-50',
                on && 'bg-primary/5',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-5 shrink-0 place-items-center border-2 transition',
                  single ? 'rounded-full' : 'rounded-md',
                  on ? 'border-primary bg-primary' : 'border-muted-foreground/40',
                )}
              >
                {on &&
                  (single ? (
                    <span className="size-2 rounded-full bg-primary-foreground" />
                  ) : (
                    <svg viewBox="0 0 12 12" className="size-3 text-primary-foreground">
                      <path
                        d="M2 6.5 4.8 9 10 3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                    </svg>
                  ))}
              </span>
              <span className="min-w-0 flex-1">
                {pick(option.nameEn, option.nameAr)}
                {!option.isAvailable && (
                  <span className="ms-2 text-xs font-medium text-destructive">
                    {t('shop.item.soldOut')}
                  </span>
                )}
              </span>
              {option.price > 0 && (
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  +{currency(option.price)}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
