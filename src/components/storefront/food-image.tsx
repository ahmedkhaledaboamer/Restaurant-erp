import { UtensilsCrossed } from 'lucide-react'
import { useCallback, useState } from 'react'
import type { MenuImage } from '@/features/customer-menu/schemas/menu.schema'
import { cn } from '@/lib/utils'

interface FoodImageProps {
  image: MenuImage | null | undefined
  alt: string
  /** The `sizes` attribute: how wide the image is rendered, so the browser picks 400w or 800w */
  sizes: string
  className?: string
  /** Above-the-fold images load eagerly with high priority */
  priority?: boolean
}

/**
 * Lazy photo over a tiny blurred preview (inlined in the menu data), faded in once decoded.
 * The wrapper sets the aspect ratio, so nothing shifts while loading.
 */
export function FoodImage({ image, alt, sizes, className, priority }: FoodImageProps) {
  const [loaded, setLoaded] = useState(false)
  // Images served from cache can finish before React attaches onLoad
  const ref = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth > 0) setLoaded(true)
  }, [])

  if (!image)
    return (
      <div
        className={cn('grid place-items-center bg-muted text-muted-foreground/50', className)}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
      >
        <UtensilsCrossed className="size-1/4 max-h-10 max-w-10" aria-hidden />
      </div>
    )

  return (
    <div
      className={cn('relative overflow-hidden bg-muted bg-cover bg-center', className)}
      style={{ backgroundImage: `url("${image.blurDataUrl}")` }}
    >
      <img
        ref={ref}
        src={image.src}
        srcSet={image.srcSet}
        sizes={sizes}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        draggable={false}
        onLoad={() => setLoaded(true)}
        className={cn(
          'size-full object-cover transition-opacity duration-500 motion-reduce:transition-none',
          loaded ? 'opacity-100' : 'opacity-0',
        )}
      />
    </div>
  )
}
