import { Flame, ImageOff, Timer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/back-office/segmented'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { formatCurrency, formatNumber } from '@/lib/format'
import { ensureLanguage } from '@/lib/i18n'
import type { ItemFormValues } from '../schemas/menu-admin.schema'

/** Live preview of the customer menu card, in English and Arabic. */
export function ItemPreview({ values }: { values: ItemFormValues }) {
  const { t, i18n } = useTranslation()
  const [lang, setLang] = useState<'en' | 'ar'>(i18n.language === 'ar' ? 'ar' : 'en')
  const tl = i18n.getFixedT(lang)
  const name = lang === 'ar' ? values.nameAr || values.nameEn : values.nameEn
  const description = lang === 'ar' ? values.descriptionAr : values.descriptionEn
  const price = values.sizes.length
    ? Math.min(...values.sizes.map((s) => Number(s.prices.dineIn) || 0))
    : Number(values.prices.dineIn) || 0
  const unavailable = !values.isAvailable || Boolean(values.soldOutUntil)

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">{t('bo.menu.preview.title')}</div>
        <Segmented
          size="sm"
          aria-label={t('bo.menu.preview.language')}
          value={lang}
          onChange={(next) => void ensureLanguage(next).then(() => setLang(next))}
          options={[
            { value: 'en', label: 'EN' },
            { value: 'ar', label: 'ع' },
          ]}
        />
      </div>
      <Card dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="overflow-hidden">
        <div className="relative aspect-[4/3] bg-muted">
          {values.images[0] ? (
            <img src={values.images[0]} alt="" className="size-full object-cover" />
          ) : (
            <div className="grid size-full place-items-center text-muted-foreground/50">
              <ImageOff className="size-8" />
            </div>
          )}
          {unavailable && (
            <div className="absolute inset-0 grid place-items-center bg-background/60 text-sm font-semibold">
              {tl('bo.menu.availability.soldOut')}
            </div>
          )}
          {values.tags.length > 0 && (
            <div className="absolute start-2 top-2 flex flex-wrap gap-1">
              {values.tags.slice(0, 2).map((tag) => (
                <Badge key={tag} variant="gold">
                  {tl(`shop.tags.${tag}`)}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-semibold leading-snug">{name || tl('bo.menu.preview.untitled')}</h3>
            <span className="num shrink-0 font-semibold text-primary">
              {values.sizes.length > 0 && (
                <span className="text-xs font-normal text-muted-foreground">
                  {tl('bo.menu.preview.from')}{' '}
                </span>
              )}
              {formatCurrency(price, lang)}
            </span>
          </div>
          {description && (
            <p className="line-clamp-2 text-sm text-muted-foreground">{description}</p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {Number(values.calories) > 0 && (
              <span className="inline-flex items-center gap-1">
                <Flame className="size-3.5" />
                {tl('bo.menu.preview.kcal', { value: formatNumber(Number(values.calories)) })}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Timer className="size-3.5" />
              {tl('bo.menu.preview.minutes', { value: values.prepMinutes })}
            </span>
          </div>
          {values.allergens.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              {tl('bo.menu.preview.contains')}{' '}
              {values.allergens
                .map((a) => tl(`shop.allergens.${a}`))
                .join(lang === 'ar' ? '، ' : ', ')}
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}
