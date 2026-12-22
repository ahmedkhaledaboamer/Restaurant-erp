import { zodResolver } from '@hookform/resolvers/zod'
import { type ReactNode, useEffect } from 'react'
import { type DefaultValues, type FieldValues, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'
import { ErrorState } from '@/components/shared/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { applyFieldErrors } from '@/features/inventory/api/bo-cache'
import { usePermission } from '@/hooks/use-permission'
import { useSystemConfig, useUpdateConfig } from '../api/use-system-config'
import type { ConfigSection, SystemConfig } from '../schemas/system-config.schema'
import { UnsavedChangesBar } from './settings-section'

/** Placeholder for a settings page while its data loads. */
export function SettingsSkeleton({ sections = 2 }: { sections?: number }) {
  return (
    <div className="space-y-8" aria-busy>
      {Array.from({ length: sections }).map((_, i) => (
        <div key={i} className="grid gap-4 lg:grid-cols-[minmax(0,280px)_1fr] lg:gap-8">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-52" />
          </div>
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ))}
    </div>
  )
}

/** Loads the settings record and hands one section to the page; skeleton and retry built in. */
export function ConfigSectionPage<S extends ConfigSection>({
  section,
  children,
  sections,
}: {
  section: S
  children: (value: SystemConfig[S]) => ReactNode
  sections?: number
}) {
  const query = useSystemConfig()
  if (query.isPending) return <SettingsSkeleton sections={sections} />
  if (query.isError)
    return (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    )
  return <>{children(query.data[section])}</>
}

/**
 * Form state for one settings section: validation, save (settings.edit, audited server-side),
 * server field errors and the sticky Discard / Save bar.
 */
export function useSectionForm<S extends ConfigSection>(
  section: S,
  schema: z.ZodType<SystemConfig[S], z.ZodTypeDef, unknown>,
  value: SystemConfig[S],
) {
  const { t } = useTranslation()
  const canEdit = usePermission('settings.edit')
  const save = useUpdateConfig(section)
  type Values = SystemConfig[S] & FieldValues
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: value as DefaultValues<Values>,
  })
  useEffect(() => form.reset(value as Values), [value, form])

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(values, { onError: (error) => applyFieldErrors(error, form.setError) }),
  )
  const bar = (
    <UnsavedChangesBar
      visible={canEdit && form.formState.isDirty}
      saving={save.isPending}
      onDiscard={() => form.reset(value as Values)}
      label={t('common.unsavedChanges')}
      discardLabel={t('common.discard')}
      saveLabel={t('common.saveChanges')}
    />
  )
  return { form, canEdit, disabled: !canEdit, save, onSubmit, bar }
}

/** A labelled on/off row (switch on the end side). */
export function ToggleRow({
  label,
  hint,
  children,
}: {
  label: ReactNode
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
      <div className="min-w-0 space-y-0.5">
        <div className="text-sm font-medium">{label}</div>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}
