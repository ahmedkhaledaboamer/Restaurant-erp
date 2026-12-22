import { LocateFixed, MapPin } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/hooks/use-locale'

interface MapPickerProps {
  lat: number | null
  lng: number | null
  onChange: (position: { lat: number; lng: number }) => void
}

/**
 * Map placeholder with the same contract a Google Maps picker will have (lat/lng in, pin out).
 * To go live: render `@vis.gl/react-google-maps` <Map> + a draggable <AdvancedMarker> here and
 * call `onChange` on drag end — nothing else in checkout changes.
 */
export function MapPicker({ lat, lng, onChange }: MapPickerProps) {
  const { t } = useTranslation()
  const { number } = useLocale()
  const [locating, setLocating] = useState(false)
  const [denied, setDenied] = useState(false)
  const pinned = lat != null && lng != null

  const locate = () => {
    if (!('geolocation' in navigator)) return setDenied(true)
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false)
        setDenied(false)
        onChange({ lat: p.coords.latitude, lng: p.coords.longitude })
      },
      () => {
        setLocating(false)
        setDenied(true)
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border">
      <div
        className="relative grid h-36 place-items-center bg-muted"
        style={{
          backgroundImage:
            'linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px), radial-gradient(circle at 30% 40%, hsl(var(--primary) / 0.12), transparent 45%)',
          backgroundSize: '28px 28px, 28px 28px, 100% 100%',
        }}
        role="img"
        aria-label={pinned ? t('shop.map.pinned') : t('shop.map.placeholder')}
      >
        <MapPin
          className={
            pinned
              ? 'size-9 fill-primary/20 text-primary drop-shadow'
              : 'size-8 text-muted-foreground/60'
          }
          aria-hidden
        />
        {pinned && (
          <span
            className="absolute bottom-2 start-2 rounded-md bg-background/90 px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground"
            dir="ltr"
          >
            {number(lat, { maximumFractionDigits: 5 })}, {number(lng, { maximumFractionDigits: 5 })}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <p className="text-xs text-muted-foreground">
          {denied ? t('shop.map.denied') : t('shop.map.hint')}
        </p>
        <Button
          type="button"
          variant="soft"
          className="h-11 rounded-xl"
          onClick={locate}
          loading={locating}
        >
          {!locating && <LocateFixed aria-hidden />}
          {t('shop.map.useLocation')}
        </Button>
      </div>
    </div>
  )
}
