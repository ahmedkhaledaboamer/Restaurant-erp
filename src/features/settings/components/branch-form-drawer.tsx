import { zodResolver } from '@hookform/resolvers/zod'
import { type ComponentProps, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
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
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { isApiError } from '@/services/api'
import { useSaveBranch } from '../api/use-settings'
import {
  type Branch,
  type BranchFormInput,
  branchFormSchema,
  type BranchFormValues,
} from '../schemas/settings.schema'

const toValues = (branch: Branch | null | undefined): BranchFormInput =>
  branch
    ? {
        code: branch.code,
        nameEn: branch.nameEn,
        nameAr: branch.nameAr,
        address: branch.address,
        phone: branch.phone,
        email: branch.email,
        managerName: branch.managerName,
        tablesCount: branch.tablesCount,
        isMain: branch.isMain,
        active: branch.status === 'active',
      }
    : {
        code: '',
        nameEn: '',
        nameAr: '',
        address: '',
        phone: '+971',
        email: '',
        managerName: '',
        tablesCount: 0,
        isMain: false,
        active: true,
      }

export function BranchFormDrawer({
  open,
  onOpenChange,
  branch,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  branch?: Branch | null
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const save = useSaveBranch()
  const form = useForm<BranchFormInput, unknown, BranchFormValues>({
    resolver: zodResolver(branchFormSchema),
    defaultValues: toValues(branch),
  })

  useEffect(() => {
    if (open) form.reset(toValues(branch))
  }, [open, branch, form])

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

  const onSubmit = form.handleSubmit(async ({ active, ...values }) => {
    try {
      await save.mutateAsync({
        id: branch?.id,
        payload: { ...values, status: active ? 'active' : 'inactive' },
      })
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          form.setError(field as keyof BranchFormInput, { message }, { shouldFocus: true })
        }
      }
    }
  })

  const text = (
    name: 'nameEn' | 'nameAr' | 'email' | 'managerName',
    label: string,
    props: ComponentProps<typeof Input> = {},
    required = false,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel required={required}>{label}</FormLabel>
          <FormControl>
            <Input {...props} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {branch ? t('settings.branches.editTitle') : t('settings.branches.createTitle')}
          </SheetTitle>
          <SheetDescription>{t('settings.branches.formDescription')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>{t('settings.branches.code')}</FormLabel>
                      <FormControl>
                        <Input
                          dir="ltr"
                          placeholder="DXB-05"
                          className="font-mono uppercase"
                          {...field}
                          onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {text('nameEn', t('settings.branches.nameEn'), { dir: 'ltr', lang: 'en' }, true)}
              </div>
              {text('nameAr', t('settings.branches.nameAr'), { dir: 'rtl', lang: 'ar' }, true)}
              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>{t('settings.branches.address')}</FormLabel>
                    <FormControl>
                      <Textarea rows={2} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>{t('settings.branches.phone')}</FormLabel>
                      <FormControl>
                        <Input
                          type="tel"
                          dir="ltr"
                          className="num"
                          placeholder="+97144501200"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {text('email', t('settings.branches.email'), { type: 'email', dir: 'ltr' })}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {text('managerName', t('settings.branches.manager'))}
                <FormField
                  control={form.control}
                  name="tablesCount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('settings.branches.tables')}</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={500}
                          className="num"
                          {...field}
                          value={field.value as number | string}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              {(
                [
                  ['isMain', t('settings.branches.isMain'), t('settings.branches.isMainHint')],
                  ['active', t('settings.branches.active'), t('settings.branches.activeHint')],
                ] as const
              ).map(([name, label, hint]) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between gap-4 rounded-lg border p-3 shadow-soft">
                      <div className="space-y-0.5">
                        <FormLabel>{label}</FormLabel>
                        <FormDescription>{hint}</FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={name === 'isMain' && branch?.isMain}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              ))}
            </SheetBody>
            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => void requestClose()}
                disabled={save.isPending}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {branch ? t('common.saveChanges') : t('settings.branches.create')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
