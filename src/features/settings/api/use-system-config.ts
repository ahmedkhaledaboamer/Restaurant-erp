import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAppSelector } from '@/app/hooks'
import { shopKeys } from '@/features/customer-menu/api/use-menu'
import { opsKeys } from '@/features/orders/api/ops-keys'
import type { OpsSettings } from '@/features/orders/schemas/ops.schema'
import { getErrorMessage } from '@/lib/errors'
import i18n from '@/lib/i18n'
import { isApiError, opsApi, systemConfigApi } from '@/services/api'
import type {
  ConfigSection,
  DataEntity,
  SystemConfig,
  ZoneFormValues,
} from '../schemas/system-config.schema'

export const configKeys = {
  all: ['config'] as const,
  admin: ['config', 'admin'] as const,
  runtime: ['config', 'runtime'] as const,
  public: ['config', 'public'] as const,
  zones: ['config', 'zones'] as const,
}

const onError = (error: unknown) => {
  if (isApiError(error) && error.fieldErrors) return
  toast.error(getErrorMessage(error))
}

/** The full settings record (Settings pages). */
export function useSystemConfig() {
  return useQuery({
    queryKey: configKeys.admin,
    queryFn: ({ signal }) => systemConfigApi.get(signal),
  })
}

/** Saves one section; POS, receipts and the storefront pick the change up on their next read. */
export function useUpdateConfig<S extends ConfigSection>(section: S) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (values: SystemConfig[S]) => systemConfigApi.update(section, values),
    onSuccess: (config) => {
      qc.setQueryData(configKeys.admin, config)
      void qc.invalidateQueries({ queryKey: configKeys.runtime })
      void qc.invalidateQueries({ queryKey: configKeys.public })
      void qc.invalidateQueries({ queryKey: ['audit'] })
      if (section === 'notifications') void qc.invalidateQueries({ queryKey: ['notifications'] })
      toast.success(i18n.t('settings.toast.saved'))
    },
    onError,
  })
}

/** Receipt layout, printers, channels and brand for any signed-in screen. */
export function useRuntimeConfig() {
  const signedIn = useAppSelector((s) => Boolean(s.auth.token))
  return useQuery({
    queryKey: configKeys.runtime,
    queryFn: ({ signal }) => systemConfigApi.runtime(signal),
    staleTime: 5 * 60_000,
    enabled: signedIn,
  })
}

/** Brand, open order types and payment methods for the storefront. */
export function usePublicConfig() {
  return useQuery({
    queryKey: configKeys.public,
    queryFn: ({ signal }) => systemConfigApi.public(signal),
    staleTime: 5 * 60_000,
  })
}

/* ─── Delivery zones ────────────────────────────────────────────────────── */

export function useZonesAdmin() {
  return useQuery({
    queryKey: configKeys.zones,
    queryFn: ({ signal }) => systemConfigApi.zones(signal),
  })
}

function useInvalidateZones() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: configKeys.zones })
    void qc.invalidateQueries({ queryKey: shopKeys.zones })
    void qc.invalidateQueries({ queryKey: opsKeys.menu() })
    void qc.invalidateQueries({ queryKey: ['audit'] })
  }
}

export function useSaveZone() {
  const invalidate = useInvalidateZones()
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: ZoneFormValues }) =>
      id ? systemConfigApi.updateZone(id, values) : systemConfigApi.createZone(values),
    onSuccess: (zone, { id }) => {
      invalidate()
      toast.success(
        i18n.t(id ? 'settings.zones.updated' : 'settings.zones.created', {
          name: i18n.language === 'ar' ? zone.nameAr : zone.nameEn,
        }),
      )
    },
    onError,
  })
}

export function useDeleteZone() {
  const invalidate = useInvalidateZones()
  return useMutation({
    mutationFn: (id: string) => systemConfigApi.deleteZone(id),
    onSuccess: () => {
      invalidate()
      toast.success(i18n.t('settings.zones.deleted'))
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })
}

/* ─── POS approval limits (Phase 3 settings) ────────────────────────────── */

export function useOpsLimits() {
  return useQuery({
    queryKey: opsKeys.settings(),
    queryFn: ({ signal }) => opsApi.settings(signal),
  })
}

export function useUpdateOpsLimits() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (values: OpsSettings) => opsApi.updateSettings(values),
    onSuccess: (settings) => {
      qc.setQueryData(opsKeys.settings(), settings)
      void qc.invalidateQueries({ queryKey: ['audit'] })
      toast.success(i18n.t('settings.toast.saved'))
    },
    onError,
  })
}

/* ─── Data tools ────────────────────────────────────────────────────────── */

export function useImportData() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      entity,
      rows,
      keyField,
    }: {
      entity: DataEntity
      rows: Record<string, unknown>[]
      keyField: string
    }) => systemConfigApi.importData(entity, rows, keyField),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['audit'] }),
    onError: (error) => toast.error(getErrorMessage(error)),
  })
}
