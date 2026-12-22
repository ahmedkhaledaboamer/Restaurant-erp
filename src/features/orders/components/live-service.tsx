/**
 * Mock API only: the demo action "Start a live service now". It fills Downtown with a running
 * service (tables, KDS tickets, deliveries, an open shift) timestamped from now, ignoring the
 * opening hours, so the POS, KDS and floor plan can be shown when the restaurant is closed.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, MoonStar, PlayCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button, type ButtonProps } from '@/components/ui/button'
import { useLocale } from '@/hooks/use-locale'
import { usePermission } from '@/hooks/use-permission'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { opsApi, USE_MOCKS } from '@/services/api'
import { useAppSelector } from '@/app/hooks'
import { opsKeys } from '../api/ops-keys'

/** Owners, managers and settings editors run demos; nobody does on a real API. */
export function useCanStartLiveService() {
  const roleKey = useAppSelector((s) => s.auth.user?.roleKey)
  const canEditSettings = usePermission('settings.edit')
  return USE_MOCKS && (canEditSettings || roleKey === 'owner' || roleKey === 'manager')
}

function useStartLiveService() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => opsApi.startLiveService(),
    onSuccess: (result) => {
      toast.success(t('ops.liveService.started', { orders: result.orders, tables: result.tables }))
      // Every screen (POS, KDS, floor, dashboard) shows the new service
      void queryClient.invalidateQueries()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })
}

/** The demo action's button, labelled as a demo. Renders nothing for people who can't use it. */
export function StartLiveServiceButton({
  size = 'lg',
  variant = 'default',
  className,
}: Pick<ButtonProps, 'size' | 'variant' | 'className'>) {
  const { t } = useTranslation()
  const allowed = useCanStartLiveService()
  const start = useStartLiveService()
  if (!allowed) return null
  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      disabled={start.isPending}
      onClick={() => start.mutate()}
      data-testid="start-live-service"
    >
      {start.isPending ? <Loader2 className="animate-spin" /> : <PlayCircle />}
      {t('ops.liveService.start')}
      <Badge
        variant="gold"
        // On the filled button the gold badge would vanish into the brand colour
        className={cn(
          'ms-1',
          variant === 'default' && 'border-transparent bg-white/20 text-primary-foreground',
        )}
      >
        {t('ops.liveService.demo')}
      </Badge>
    </Button>
  )
}

/**
 * Offered on an empty KDS or floor plan while the restaurant is closed and nothing is in
 * progress at the branch the demo runs at.
 */
export function LiveServiceCta({
  branchId,
  layout = 'stacked',
  className,
}: {
  /** The branch on screen (null: all branches) */
  branchId: string | null
  layout?: 'stacked' | 'banner'
  className?: string
}) {
  const { t } = useTranslation()
  const { pick } = useLocale()
  const allowed = useCanStartLiveService()
  const status = useQuery({
    queryKey: [...opsKeys.live(), 'demo-service'],
    queryFn: ({ signal }) => opsApi.liveServiceStatus(signal),
    enabled: allowed,
    staleTime: 30_000,
  })
  const data = status.data
  if (!allowed || !data || data.open || data.activeOrders > 0) return null
  if (branchId && branchId !== data.branchId) return null

  return (
    <div
      className={cn(
        'flex items-center gap-4 rounded-2xl border border-dashed p-4',
        layout === 'stacked'
          ? 'max-w-md flex-col text-center'
          : 'flex-col text-center sm:flex-row sm:text-start',
        className,
      )}
      data-testid="live-service-cta"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
        <MoonStar className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold">{t('ops.liveService.closedTitle')}</p>
        <p className="text-sm text-muted-foreground">
          {t('ops.liveService.closedDescription', {
            branch: pick(data.branchNameEn, data.branchNameAr),
          })}
        </p>
      </div>
      <StartLiveServiceButton className="shrink-0" />
    </div>
  )
}

/** Settings → Preferences → Mock API, next to "Reset demo data". */
export function LiveServiceMockRow() {
  const { t } = useTranslation()
  const allowed = useCanStartLiveService()
  if (!allowed) return null
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-gold/35 bg-gold/5 p-3 sm:flex-row sm:items-center sm:justify-between"
      data-testid="mock-live-service"
    >
      <p className="text-sm">{t('ops.liveService.hint')}</p>
      <StartLiveServiceButton size="default" variant="outline" className="shrink-0" />
    </div>
  )
}
