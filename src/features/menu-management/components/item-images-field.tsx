import { ImagePlus, Star, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { SortableList } from '@/components/back-office/sortable-list'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { readImageAsDataUrl } from '@/lib/utils'

const MAX_IMAGES = 6
const MAX_BYTES = 4 * 1024 * 1024

/**
 * Item photos: add several, drag to reorder (the first is the cover), and see how the selected
 * photo is cropped on the menu card (4:3) and in the POS / cart thumbnail (square).
 */
export function ItemImagesField({
  value,
  onChange,
  disabled,
}: {
  value: string[]
  onChange: (next: string[]) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState(0)
  const [busy, setBusy] = useState(false)
  const current = value[Math.min(selected, value.length - 1)]

  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      const room = MAX_IMAGES - value.length
      const accepted = [...files].filter((f) => f.type.startsWith('image/') && f.size <= MAX_BYTES)
      if (accepted.length < files.length) toast.error(t('upload.tooLarge', { size: '4 MB' }))
      const urls = await Promise.all(accepted.slice(0, room).map((f) => readImageAsDataUrl(f, 800)))
      onChange([...value, ...urls])
    } catch {
      toast.error(t('upload.failed'))
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
      <div className="space-y-2">
        <SortableList
          layout="grid"
          className="flex flex-wrap gap-2"
          items={value}
          getId={(src, i) => `${i}:${src.slice(-24)}`}
          onReorder={(next) => {
            onChange(next)
            setSelected(0)
          }}
          disabled={disabled}
          renderItem={(src, i, handle) => (
            <div
              className={`group relative size-24 overflow-hidden rounded-lg border-2 bg-muted ${i === selected ? 'border-primary' : 'border-transparent'}`}
            >
              <button
                type="button"
                className="block size-full"
                onClick={() => setSelected(i)}
                aria-label={t('bo.menu.images.select', { n: i + 1 })}
                aria-pressed={i === selected}
              >
                <img src={src} alt="" className="size-full object-cover" />
              </button>
              {i === 0 && (
                <Badge variant="gold" className="absolute bottom-1 start-1">
                  <Star />
                  {t('bo.menu.images.cover')}
                </Badge>
              )}
              <div className="absolute inset-x-0 top-0 flex justify-between bg-gradient-to-b from-black/40 to-transparent p-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [&_button]:text-white">
                {handle}
                {!disabled && (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="size-7 hover:bg-black/30"
                    onClick={() => onChange(value.filter((_, k) => k !== i))}
                    aria-label={t('bo.menu.images.remove', { n: i + 1 })}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </div>
          )}
        />
        {!disabled && value.length < MAX_IMAGES && (
          <label
            htmlFor={inputId}
            className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            <ImagePlus className="size-5" />
            {busy ? t('common.loading') : t('bo.menu.images.add', { max: MAX_IMAGES })}
            <input
              id={inputId}
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => void add(e.target.files)}
            />
          </label>
        )}
        <p className="text-xs text-muted-foreground">{t('bo.menu.images.hint')}</p>
      </div>

      {current && (
        <div className="space-y-1.5" aria-label={t('bo.menu.images.cropPreview')}>
          <div className="text-xs font-medium text-muted-foreground">
            {t('bo.menu.images.cropPreview')}
          </div>
          <div className="flex items-end gap-3">
            <figure className="space-y-1">
              <img
                src={current}
                alt=""
                className="aspect-[4/3] w-40 rounded-lg object-cover ring-1 ring-border"
              />
              <figcaption className="text-[11px] text-muted-foreground">
                {t('bo.menu.images.cardCrop')}
              </figcaption>
            </figure>
            <figure className="space-y-1">
              <img
                src={current}
                alt=""
                className="size-16 rounded-lg object-cover ring-1 ring-border"
              />
              <figcaption className="text-[11px] text-muted-foreground">
                {t('bo.menu.images.thumbCrop')}
              </figcaption>
            </figure>
          </div>
        </div>
      )}
    </div>
  )
}
