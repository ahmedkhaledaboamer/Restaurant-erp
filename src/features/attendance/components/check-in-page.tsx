import { Crosshair, LogIn, LogOut, MapPin, MapPinOff, Navigation } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import {
  BlockSkeleton,
  dubaiTime,
  useDuration,
} from '@/features/employees/components/people-shared'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { isApiError } from '@/services/api'
import { useCheckIn, useCheckInStatus } from '../api/use-attendance'
import { AttendanceStatusBadge } from './attendance-page'

type Position = { lat: number; lng: number; accuracy: number }

/**
 * Mobile check-in: the phone's location must be within the branch radius. In the demo,
 * "Simulate being at the branch" sends the branch coordinates (a real device uses GPS).
 */
export function CheckInPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const duration = useDuration()
  const status = useCheckInStatus()
  const checkIn = useCheckIn()
  const [simulate, setSimulate] = useState(true)
  const [locating, setLocating] = useState(false)
  const [last, setLast] = useState<{ distance?: number; position?: Position } | null>(null)

  const s = status.data
  const today = s?.today ?? null
  const clockedIn = Boolean(today?.actualIn && !today.actualOut)

  const locate = () =>
    new Promise<Position>((resolve, reject) => {
      if (simulate && s?.branch) {
        // ±40 m jitter around the branch
        resolve({
          lat: s.branch.lat + (Math.random() - 0.5) * 0.0007,
          lng: s.branch.lng + (Math.random() - 0.5) * 0.0007,
          accuracy: 12,
        })
        return
      }
      if (!('geolocation' in navigator)) return reject(new Error('unsupported'))
      navigator.geolocation.getCurrentPosition(
        (p) =>
          resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        (e) => reject(e),
        { enableHighAccuracy: true, timeout: 10_000 },
      )
    })

  const submit = async () => {
    setLocating(true)
    try {
      const position = await locate()
      setLast({ position })
      const r = await checkIn.mutateAsync(position)
      toast.success(
        t(r.action === 'in' ? 'hr.clock.clockedIn' : 'hr.clock.clockedOut', {
          name: r.employeeName,
          time: dubaiTime(r.at),
        }),
      )
    } catch (error) {
      if (isApiError(error) && error.code === 'OUT_OF_RANGE')
        setLast((prev) => ({ ...prev, distance: Number(error.details?.distance) }))
      else if (!isApiError(error)) toast.error(t('hr.checkIn.locationError'))
      else toast.error(getErrorMessage(error))
    } finally {
      setLocating(false)
    }
  }

  return (
    <>
      <PageHeader
        title={t('nav.checkIn')}
        description={t('hr.checkIn.description')}
        breadcrumbs={[{ label: t('nav.groups.people') }, { label: t('nav.checkIn') }]}
      />
      <div className="mx-auto w-full max-w-md space-y-4">
        {status.isError ? (
          <ErrorState error={status.error} onRetry={() => void status.refetch()} />
        ) : !s ? (
          <BlockSkeleton rows={5} />
        ) : !s.employee ? (
          <EmptyState
            icon={MapPinOff}
            title={t('hr.checkIn.noEmployee')}
            description={t('hr.checkIn.noEmployeeHint')}
          />
        ) : (
          <>
            <Card>
              <CardContent className="space-y-4 p-6 text-center">
                <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary/10 text-primary">
                  <MapPin className="size-8" aria-hidden />
                </div>
                <div>
                  <p className="text-lg font-semibold">{s.employee.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {s.branch ? locale.localized(s.branch) : '—'} ·{' '}
                    {t('hr.checkIn.radius', { meters: s.radiusMeters })}
                  </p>
                </div>
                {today && (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
                    <AttendanceStatusBadge status={today.status} />
                    {today.scheduledIn && (
                      <span className="num text-muted-foreground" dir="ltr">
                        {t('hr.attendance.scheduled')} {dubaiTime(today.scheduledIn)}–
                        {dubaiTime(today.scheduledOut)}
                      </span>
                    )}
                  </div>
                )}
                {today?.actualIn && (
                  <p className="text-sm">
                    {t('hr.checkIn.inAt', { time: dubaiTime(today.actualIn) })}
                    {today.actualOut &&
                      ` · ${t('hr.checkIn.outAt', { time: dubaiTime(today.actualOut) })}`}
                    {today.workedMinutes > 0 && ` · ${duration(today.workedMinutes)}`}
                  </p>
                )}
                <Button
                  size="lg"
                  className="h-14 w-full text-base"
                  variant={clockedIn ? 'outline' : 'default'}
                  loading={locating || checkIn.isPending}
                  onClick={() => void submit()}
                >
                  {clockedIn ? <LogOut /> : <LogIn />}
                  {clockedIn ? t('hr.checkIn.checkOut') : t('hr.checkIn.checkIn')}
                </Button>
                {last?.distance != null && (
                  <p
                    role="alert"
                    className="rounded-md bg-destructive/10 p-2 text-sm text-destructive"
                  >
                    {t('hr.checkIn.tooFar', { distance: last.distance, radius: s.radiusMeters })}
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-3 p-4 text-sm">
                <label className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <Crosshair className="size-4 text-muted-foreground" aria-hidden />
                    {t('hr.checkIn.simulate')}
                  </span>
                  <Switch checked={simulate} onCheckedChange={setSimulate} />
                </label>
                <p className="text-xs text-muted-foreground">{t('hr.checkIn.simulateHint')}</p>
                {last?.position && (
                  <p
                    className="num flex items-center gap-2 text-xs text-muted-foreground"
                    dir="ltr"
                  >
                    <Navigation className="size-3.5" aria-hidden />
                    {last.position.lat.toFixed(5)}, {last.position.lng.toFixed(5)} · ±
                    {Math.round(last.position.accuracy)} m
                  </p>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </>
  )
}
