import { zodResolver } from '@hookform/resolvers/zod'
import { Check } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import { useCreateRole, useRoles, useUpdateRole } from '../api/use-roles'
import { type Role, ROLE_COLORS, roleFormSchema, type RoleFormValues } from '../schemas/role.schema'
import { ROLE_COLOR_CLASSES } from './role-badge'

const NONE = '__none'

const toValues = (role: Role | null | undefined, copyFrom?: Role | null): RoleFormValues =>
  role
    ? { nameEn: role.nameEn, nameAr: role.nameAr, description: role.description, color: role.color }
    : {
        nameEn: '',
        nameAr: '',
        description: '',
        color: copyFrom?.color ?? 'violet',
        copyFromRoleId: copyFrom?.id,
      }

interface RoleFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this role; omit to create */
  role?: Role | null
  /** Pre-select "copy permissions from" (duplicate action) */
  copyFrom?: Role | null
  onCreated?: (role: Role) => void
}

export function RoleFormDialog({
  open,
  onOpenChange,
  role,
  copyFrom,
  onCreated,
}: RoleFormDialogProps) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const roles = useRoles({ enabled: open && !role })
  const create = useCreateRole()
  const update = useUpdateRole()
  const form = useForm<RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    defaultValues: toValues(role, copyFrom),
  })

  useEffect(() => {
    if (open) form.reset(toValues(role, copyFrom))
  }, [open, role, copyFrom, form])

  const onSubmit = form.handleSubmit(async ({ copyFromRoleId, ...values }) => {
    try {
      if (role) {
        await update.mutateAsync({ id: role.id, payload: values })
      } else {
        const source = roles.data?.find((r) => r.id === copyFromRoleId)
        const created = await create.mutateAsync({
          ...values,
          permissions: source?.permissions ?? [],
        })
        onCreated?.(created)
      }
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          form.setError(field as keyof RoleFormValues, { message }, { shouldFocus: true })
        }
      }
    }
  })

  const saving = create.isPending || update.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {role ? t('roles.form.editTitle') : t('roles.form.createTitle')}
          </DialogTitle>
          <DialogDescription>
            {role ? t('roles.form.editDescription') : t('roles.form.createDescription')}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="nameEn"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('roles.fields.nameEn')}</FormLabel>
                    <FormControl>
                      <Input dir="ltr" lang="en" placeholder="Shift Supervisor" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="nameAr"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('roles.fields.nameAr')}</FormLabel>
                    <FormControl>
                      <Input dir="rtl" lang="ar" placeholder="مشرف الوردية" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('roles.fields.description')}</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder={t('roles.form.descriptionPlaceholder')}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('roles.fields.color')}</FormLabel>
                  <div
                    role="radiogroup"
                    aria-label={t('roles.fields.color')}
                    className="flex flex-wrap gap-2"
                  >
                    {ROLE_COLORS.map((color) => {
                      const selected = field.value === color
                      return (
                        <button
                          key={color}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={t(`roles.colors.${color}`)}
                          onClick={() => field.onChange(color)}
                          className={cn(
                            'grid size-8 place-items-center rounded-full text-white ring-offset-2 ring-offset-background transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            ROLE_COLOR_CLASSES[color].dot,
                            selected && 'ring-2 ring-foreground/70',
                          )}
                        >
                          {selected && <Check className="size-4" strokeWidth={3} />}
                        </button>
                      )
                    })}
                  </div>
                </FormItem>
              )}
            />
            {!role && (
              <FormField
                control={form.control}
                name="copyFromRoleId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('roles.fields.copyFrom')}</FormLabel>
                    <Select
                      value={field.value ?? NONE}
                      onValueChange={(v) => field.onChange(v === NONE ? undefined : v)}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NONE}>{t('roles.form.startEmpty')}</SelectItem>
                        {roles.data?.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            <span className="flex items-center gap-2">
                              <span
                                className={cn(
                                  'size-2 rounded-full',
                                  ROLE_COLOR_CLASSES[r.color].dot,
                                )}
                                aria-hidden
                              />
                              {localized(r)}
                              <span className="text-xs text-muted-foreground">
                                · {t('roles.permissionCount', { count: r.permissions.length })}
                              </span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>{t('roles.form.copyHint')}</FormDescription>
                  </FormItem>
                )}
              />
            )}
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={saving}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={saving}>
                {role ? t('common.saveChanges') : t('roles.form.create')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
