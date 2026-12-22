import { ImagePlus, Trash2, Upload } from 'lucide-react'
import { type DragEvent, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn, initials, readImageAsDataUrl } from '@/lib/utils'

const MAX_BYTES = 2 * 1024 * 1024

interface ImageUploadProps {
  value: string | null
  onChange: (value: string | null) => void
  /** Used for the initials fallback */
  name?: string
  shape?: 'circle' | 'square'
  /** Longest side of the stored (downscaled) image */
  maxSize?: number
  hint?: string
  disabled?: boolean
}

/** Avatar / logo picker with preview, drag & drop and client-side downscaling. */
export function ImageUpload({
  value,
  onChange,
  name,
  shape = 'circle',
  maxSize = 256,
  hint,
  disabled,
}: ImageUploadProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)

  const accept = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return void toast.error(t('upload.notImage'))
    if (file.size > MAX_BYTES) return void toast.error(t('upload.tooLarge', { size: '2 MB' }))
    setBusy(true)
    try {
      onChange(await readImageAsDataUrl(file, maxSize))
    } catch {
      toast.error(t('upload.failed'))
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!disabled) void accept(e.dataTransfer.files[0])
  }

  return (
    <div className="flex items-center gap-4">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'group relative grid size-20 shrink-0 cursor-pointer place-items-center overflow-hidden border-2 border-dashed bg-muted/50 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary',
          shape === 'circle' ? 'rounded-full' : 'rounded-2xl',
          value && 'border-solid border-transparent',
          dragging && 'border-primary bg-primary/5',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        {value ? (
          <>
            <img
              src={value}
              alt=""
              className={cn(
                'size-full object-cover',
                shape === 'square' && 'bg-white object-contain p-1.5',
              )}
            />
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
              <Upload className="size-5" />
            </span>
          </>
        ) : name?.trim() && shape === 'circle' ? (
          <span className="text-lg font-semibold">{initials(name)}</span>
        ) : (
          <ImagePlus className="size-6" />
        )}
        <span className="sr-only">{t('upload.choose')}</span>
      </label>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => void accept(e.target.files?.[0])}
      />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={busy}
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <Upload />
            {value ? t('upload.replace') : t('upload.upload')}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onChange(null)}
            >
              <Trash2 />
              {t('common.remove')}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {hint ?? t('upload.hint', { size: '2 MB' })}
        </p>
      </div>
    </div>
  )
}
