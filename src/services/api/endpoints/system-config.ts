import type { DeliveryZone } from '@/features/customer-menu/schemas/menu.schema'
import type {
  ConfigSection,
  DataEntity,
  ImportResult,
  PublicConfig,
  RuntimeConfig,
  SystemConfig,
  ZoneFormValues,
} from '@/features/settings/schemas/system-config.schema'
import { http } from '../client'

export const systemConfigApi = {
  /** The whole settings record (settings.view) */
  get: (signal?: AbortSignal) => http.get<SystemConfig>('/settings/config', { signal }),
  /** Replaces one section (settings.edit, audited) */
  update: <S extends ConfigSection>(section: S, values: SystemConfig[S]) =>
    http.put<SystemConfig>(`/settings/config/${section}`, values),
  /** Receipt layout, printers, channels and brand — for POS, KDS and receipts */
  runtime: (signal?: AbortSignal) => http.get<RuntimeConfig>('/config/runtime', { signal }),
  /** Brand, open order types and payment methods — for the storefront */
  public: (signal?: AbortSignal) => http.get<PublicConfig>('/public/config', { signal }),

  zones: (signal?: AbortSignal) => http.get<DeliveryZone[]>('/settings/delivery-zones', { signal }),
  createZone: (values: ZoneFormValues) =>
    http.post<DeliveryZone>('/settings/delivery-zones', values),
  updateZone: (id: string, values: ZoneFormValues) =>
    http.patch<DeliveryZone>(`/settings/delivery-zones/${id}`, values),
  deleteZone: (id: string) => http.delete<void>(`/settings/delivery-zones/${id}`),

  /** Validates and counts the rows (mock: no records change) */
  importData: (entity: DataEntity, rows: Record<string, unknown>[], keyField: string) =>
    http.post<ImportResult>(`/settings/data/${entity}/import`, { rows, keyField }),
}
