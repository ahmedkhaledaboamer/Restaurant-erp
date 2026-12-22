import { zodResolver } from '@hookform/resolvers/zod'
import { Lock } from 'lucide-react'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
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
import { applyFieldErrors, onBoError } from '@/features/inventory/api/bo-cache'
import { useLocale } from '@/hooks/use-locale'
import { useSaveAccount } from '../api/use-accounting'
import {
  ACCOUNT_TYPES,
  type AccountFormValues,
  accountFormSchema,
  type AccountRow,
  CASH_KINDS,
} from '../schemas/accounting.schema'

const NONE = '__none'

/** Create or edit an account. System accounts keep their code, type and status. */
export function AccountSheet({
  open,
  onOpenChange,
  account,
  parent,
  accounts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: AccountRow | null
  /** Pre-selected parent for a new account */
  parent: AccountRow | null
  accounts: AccountRow[]
}) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const save = useSaveAccount()
  const form = useForm<AccountFormValues>({ resolver: zodResolver(accountFormSchema) })
  const locked = Boolean(account?.system)

  useEffect(() => {
    if (!open) return
    form.reset(
      account
        ? {
            code: account.code,
            nameEn: account.nameEn,
            nameAr: account.nameAr,
            type: account.type,
            parentId: account.parentId,
            isGroup: account.isGroup,
            active: account.active,
            cashKind: account.cashKind,
            description: account.description,
          }
        : {
            code: '',
            nameEn: '',
            nameAr: '',
            type: parent?.type ?? 'expense',
            parentId: parent?.id ?? null,
            isGroup: false,
            active: true,
            cashKind: null,
            description: '',
          },
    )
  }, [open, account, parent]) // eslint-disable-line react-hooks/exhaustive-deps

  const [type, isGroup] = useWatch({ control: form.control, name: ['type', 'isGroup'] })
  const parents = accounts.filter((a) => a.isGroup && a.type === type && a.id !== account?.id)

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: account?.id ?? null, values },
      {
        onSuccess: (saved) => {
          toast.success(
            t(account ? 'fin.accounts.updated' : 'fin.accounts.created', {
              name: `${saved.code} ${localized(saved)}`,
            }),
          )
          onOpenChange(false)
        },
        onError: (e) => {
          if (!applyFieldErrors(e, form.setError)) onBoError(e)
        },
      },
    ),
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>
                {account ? t('fin.accounts.editTitle') : t('fin.accounts.add')}
              </SheetTitle>
              <SheetDescription>
                {locked ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="size-3.5" aria-hidden />
                    {t('fin.accounts.systemNote')}
                  </span>
                ) : (
                  t('fin.accounts.formDescription')
                )}
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.accounts.code')}</FormLabel>
                      <FormControl>
                        <Input
                          inputMode="numeric"
                          maxLength={4}
                          className="num"
                          disabled={locked}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.accounts.type')}</FormLabel>
                      <Select
                        value={field.value}
                        disabled={locked}
                        onValueChange={(v) => {
                          field.onChange(v)
                          form.setValue('parentId', null)
                          if (v !== 'asset') form.setValue('cashKind', null)
                        }}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {ACCOUNT_TYPES.map((ty) => (
                            <SelectItem key={ty} value={ty}>
                              {t(`fin.accountType.${ty}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="nameEn"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.accounts.nameEn')}</FormLabel>
                    <FormControl>
                      <Input dir="ltr" maxLength={80} {...field} />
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
                    <FormLabel>{t('fin.accounts.nameAr')}</FormLabel>
                    <FormControl>
                      <Input dir="rtl" lang="ar" maxLength={80} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="parentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.accounts.parent')}</FormLabel>
                    <Select
                      value={field.value ?? NONE}
                      onValueChange={(v) => field.onChange(v === NONE ? null : v)}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NONE}>{t('fin.accounts.topLevel')}</SelectItem>
                        {parents.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            <span className="num">{p.code}</span> {localized(p)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="isGroup"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between gap-3 rounded-lg border px-3 py-2">
                      <FormLabel className="font-normal">{t('fin.accounts.isGroup')}</FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          disabled={locked}
                          onCheckedChange={(v) => {
                            field.onChange(v)
                            if (v) form.setValue('cashKind', null)
                          }}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="active"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between gap-3 rounded-lg border px-3 py-2">
                      <FormLabel className="font-normal">{t('common.active')}</FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          disabled={locked}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
              {type === 'asset' && !isGroup && (
                <FormField
                  control={form.control}
                  name="cashKind"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('fin.accounts.cashKind')}</FormLabel>
                      <Select
                        value={field.value ?? NONE}
                        onValueChange={(v) =>
                          field.onChange(v === NONE ? null : (v as (typeof CASH_KINDS)[number]))
                        }
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={NONE}>{t('fin.accounts.notCash')}</SelectItem>
                          {CASH_KINDS.map((k) => (
                            <SelectItem key={k} value={k}>
                              {t(`fin.cashKind.${k}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              )}
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fin.common.description')}</FormLabel>
                    <FormControl>
                      <Textarea rows={2} maxLength={200} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {t('common.save')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
