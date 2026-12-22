import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Shuffle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { ImageUpload } from '@/components/shared/image-upload'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { ROLE_COLOR_CLASSES } from '@/features/roles/components/role-badge'
import { useLocale } from '@/hooks/use-locale'
import { LANGUAGES } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import { useCreateUser, useUpdateUser } from '../api/use-users'
import { useUserLookups } from '../api/use-user-lookups'
import {
  toUserPayload,
  type User,
  type UserFormInput,
  userFormSchema,
  type UserFormValues,
} from '../schemas/user.schema'

const emptyValues: UserFormInput = {
  name: '',
  email: '',
  phoneLocal: '',
  roleId: '',
  branchIds: [],
  pin: '',
  language: 'en',
  active: true,
  avatarUrl: null,
}

const toFormValues = (user: User | null | undefined): UserFormInput =>
  user
    ? {
        name: user.name,
        email: user.email,
        phoneLocal: user.phone.replace(/^\+971/, ''),
        roleId: user.roleId,
        branchIds: user.branchIds,
        pin: '',
        language: user.language,
        active: user.status === 'active',
        avatarUrl: user.avatarUrl,
      }
    : emptyValues

const randomPin = () => String(Math.floor(1000 + Math.random() * 9000))

interface UserFormDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this user; omit to create a new one */
  user?: User | null
  /** Disable the status switch (editing your own account) */
  isSelf?: boolean
}

export function UserFormDrawer({ open, onOpenChange, user, isSelf = false }: UserFormDrawerProps) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const confirm = useConfirm()
  const { roles, branches } = useUserLookups()
  const create = useCreateUser()
  const update = useUpdateUser()
  const [showPin, setShowPin] = useState(false)
  const mode = user ? 'edit' : 'create'

  const form = useForm<UserFormInput, unknown, UserFormValues>({
    resolver: zodResolver(userFormSchema(mode)),
    defaultValues: toFormValues(user),
  })

  // Fresh values every time the drawer opens (or switches to another user)
  useEffect(() => {
    if (open) {
      form.reset(toFormValues(user))
      setShowPin(false)
    }
  }, [open, user, form])

  const requestClose = async () => {
    if (form.formState.isDirty) {
      const discard = await confirm({
        title: t('common.discardTitle'),
        description: t('common.discardDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      if (!discard) return
    }
    onOpenChange(false)
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const payload = toUserPayload(values)
    try {
      if (user) await update.mutateAsync({ id: user.id, payload })
      else await create.mutateAsync(payload)
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          form.setError(field as keyof UserFormInput, { message }, { shouldFocus: true })
        }
      }
    }
  })

  const saving = create.isPending || update.isPending
  const name = form.watch('name')

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {mode === 'edit' ? t('users.form.editTitle') : t('users.form.createTitle')}
          </SheetTitle>
          <SheetDescription>
            {mode === 'edit'
              ? t('users.form.editDescription', { name: user?.name })
              : t('users.form.createDescription')}
          </SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <SheetBody className="space-y-6">
              <FormField
                control={form.control}
                name="avatarUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="sr-only">{t('users.fields.avatar')}</FormLabel>
                    <ImageUpload value={field.value} onChange={field.onChange} name={name} />
                  </FormItem>
                )}
              />

              <section className="space-y-4" aria-labelledby="user-form-profile">
                <h3
                  id="user-form-profile"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {t('users.form.sectionProfile')}
                </h3>
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>{t('users.fields.name')}</FormLabel>
                      <FormControl>
                        <Input
                          autoComplete="off"
                          placeholder={t('users.form.namePlaceholder')}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>{t('users.fields.email')}</FormLabel>
                        <FormControl>
                          <Input
                            type="email"
                            dir="ltr"
                            autoComplete="off"
                            placeholder="name@apexaora.ae"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="phoneLocal"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>{t('users.fields.phone')}</FormLabel>
                        <div dir="ltr">
                          <FormControl>
                            <Input
                              type="tel"
                              inputMode="tel"
                              autoComplete="off"
                              placeholder="50 123 4567"
                              leading={
                                <span className="text-sm font-medium text-muted-foreground">
                                  +971
                                </span>
                              }
                              className="ps-14"
                              {...field}
                            />
                          </FormControl>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </section>

              <Separator />

              <section className="space-y-4" aria-labelledby="user-form-access">
                <h3
                  id="user-form-access"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {t('users.form.sectionAccess')}
                </h3>
                <FormField
                  control={form.control}
                  name="roleId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>{t('users.fields.role')}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={t('users.form.rolePlaceholder')} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {roles.map((role) => (
                            <SelectItem key={role.id} value={role.id}>
                              <span className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    'size-2 rounded-full',
                                    ROLE_COLOR_CLASSES[role.color].dot,
                                  )}
                                  aria-hidden
                                />
                                {localized(role)}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="branchIds"
                  render={({ field }) => {
                    const all = branches.length > 0 && field.value.length === branches.length
                    const some = field.value.length > 0 && !all
                    const toggle = (id: string, checked: boolean) =>
                      field.onChange(
                        checked ? [...field.value, id] : field.value.filter((v) => v !== id),
                      )
                    return (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <FormLabel required>{t('users.fields.branches')}</FormLabel>
                          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                            <Checkbox
                              checked={all ? true : some ? 'indeterminate' : false}
                              onCheckedChange={(v) =>
                                field.onChange(v ? branches.map((b) => b.id) : [])
                              }
                            />
                            {t('common.selectAll')}
                          </label>
                        </div>
                        <div
                          className="grid gap-2 sm:grid-cols-2"
                          role="group"
                          aria-label={t('users.fields.branches')}
                        >
                          {branches.map((branch) => {
                            const checked = field.value.includes(branch.id)
                            return (
                              <label
                                key={branch.id}
                                className={cn(
                                  'flex cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-sm shadow-soft transition-colors hover:bg-accent/50',
                                  checked && 'border-primary/40 bg-primary/5 hover:bg-primary/5',
                                )}
                              >
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(v) => toggle(branch.id, Boolean(v))}
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium">
                                    {localized(branch)}
                                  </span>
                                  <span className="block font-mono text-[11px] text-muted-foreground">
                                    {branch.code}
                                  </span>
                                </span>
                                {branch.status === 'inactive' && (
                                  <Badge variant="muted">{t('common.inactive')}</Badge>
                                )}
                              </label>
                            )
                          })}
                        </div>
                        <FormMessage />
                      </FormItem>
                    )
                  }}
                />

                <FormField
                  control={form.control}
                  name="pin"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required={mode === 'create'}>{t('users.fields.pin')}</FormLabel>
                      <div className="flex gap-2">
                        <FormControl>
                          <Input
                            type={showPin ? 'text' : 'password'}
                            inputMode="numeric"
                            autoComplete="new-password"
                            maxLength={6}
                            dir="ltr"
                            placeholder={mode === 'edit' ? '••••' : '••••••'}
                            containerClassName="flex-1"
                            className="font-mono tracking-[0.3em]"
                            trailing={
                              <button
                                type="button"
                                onClick={() => setShowPin((s) => !s)}
                                className="grid size-7 place-items-center rounded-md hover:bg-accent hover:text-foreground"
                                aria-label={showPin ? t('auth.hidePin') : t('auth.showPin')}
                                aria-pressed={showPin}
                              >
                                {showPin ? <EyeOff /> : <Eye />}
                              </button>
                            }
                            {...field}
                            onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ''))}
                          />
                        </FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            form.setValue('pin', randomPin(), {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                            setShowPin(true)
                          }}
                        >
                          <Shuffle />
                          {t('users.form.generatePin')}
                        </Button>
                      </div>
                      <FormDescription>
                        {mode === 'edit' ? t('users.form.pinKeep') : t('users.form.pinHint')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </section>

              <Separator />

              <section className="space-y-4" aria-labelledby="user-form-prefs">
                <h3
                  id="user-form-prefs"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {t('users.form.sectionPreferences')}
                </h3>
                <FormField
                  control={form.control}
                  name="language"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('users.fields.language')}</FormLabel>
                      <FormControl>
                        <RadioGroup
                          value={field.value}
                          onValueChange={field.onChange}
                          className="grid-cols-2"
                        >
                          {LANGUAGES.map((lang) => (
                            <RadioCard
                              key={lang.code}
                              value={lang.code}
                              className="flex-row items-center"
                            >
                              <span className="grid size-8 place-items-center rounded-lg bg-muted text-xs font-semibold uppercase">
                                {lang.short}
                              </span>
                              <span className="text-sm font-medium" lang={lang.code}>
                                {lang.label}
                              </span>
                            </RadioCard>
                          ))}
                        </RadioGroup>
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="active"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between gap-4 rounded-lg border p-3 shadow-soft">
                      <div className="space-y-0.5">
                        <FormLabel>{t('users.fields.active')}</FormLabel>
                        <FormDescription>
                          {isSelf ? t('users.form.activeSelf') : t('users.form.activeHint')}
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={isSelf}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </section>
            </SheetBody>

            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => void requestClose()}
                disabled={saving}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={saving}>
                {mode === 'edit' ? t('common.saveChanges') : t('users.form.create')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
