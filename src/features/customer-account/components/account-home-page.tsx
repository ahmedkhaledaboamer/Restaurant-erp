import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Gift, LogOut, MapPin, Receipt } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setLanguage } from '@/app/ui-slice'
import { useConfirm } from '@/components/shared/confirm-dialog'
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
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { getErrorMessage } from '@/lib/errors'
import { useCustomerSignOut, useUpdateCustomerProfile } from '../api/use-customer'
import { type ProfileFormValues, profileFormSchema } from '../schemas/customer.schema'
import { selectCustomer } from '../slice'

const LINKS = [
  {
    to: '/account/orders',
    icon: Receipt,
    title: 'shop.account.tabs.orders',
    hint: 'shop.account.ordersHint',
  },
  {
    to: '/account/addresses',
    icon: MapPin,
    title: 'shop.account.tabs.addresses',
    hint: 'shop.account.addressesHint',
  },
  {
    to: '/account/loyalty',
    icon: Gift,
    title: 'shop.account.tabs.loyalty',
    hint: 'shop.account.loyaltyHint',
  },
] as const

export function AccountHomePage() {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const confirm = useConfirm()
  const customer = useAppSelector(selectCustomer)!
  const update = useUpdateCustomerProfile()
  const signOut = useCustomerSignOut()

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    values: { name: customer.name, email: customer.email, language: customer.language },
  })

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
      <section
        aria-labelledby="profile-title"
        className="rounded-2xl border bg-card p-5 shadow-soft"
      >
        <h2 id="profile-title" className="mb-4 text-lg font-bold">
          {t('shop.account.profile')}
        </h2>
        <Form {...form}>
          <form
            noValidate
            className="space-y-4"
            onSubmit={form.handleSubmit((values) =>
              update.mutate(values, {
                onSuccess: (c) => {
                  dispatch(setLanguage(c.language))
                  form.reset(values)
                  toast.success(t('shop.account.saved'))
                },
                onError: (e) => toast.error(getErrorMessage(e)),
              }),
            )}
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('shop.account.name')}</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="name" className="h-12 rounded-xl text-base" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('shop.account.email')}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="email"
                      autoComplete="email"
                      dir="ltr"
                      className="h-12 rounded-xl text-base"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="language"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('shop.account.language')}</FormLabel>
                  <RadioGroup
                    value={field.value}
                    onValueChange={field.onChange}
                    className="grid-cols-2"
                  >
                    <RadioCard
                      value="en"
                      className="min-h-11 items-center justify-center p-3"
                      lang="en"
                    >
                      English
                    </RadioCard>
                    <RadioCard
                      value="ar"
                      className="min-h-11 items-center justify-center p-3"
                      lang="ar"
                    >
                      العربية
                    </RadioCard>
                  </RadioGroup>
                </FormItem>
              )}
            />
            <Button
              type="submit"
              size="lg"
              loading={update.isPending}
              disabled={!form.formState.isDirty}
            >
              {t('common.saveChanges')}
            </Button>
          </form>
        </Form>
      </section>

      <div className="space-y-3">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="flex min-h-16 items-center gap-3 rounded-2xl border bg-card p-4 shadow-soft transition hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <link.icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t(link.title)}</span>
              <span className="block truncate text-xs text-muted-foreground">{t(link.hint)}</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground rtl:rotate-180" aria-hidden />
          </Link>
        ))}
        <Button
          variant="ghost"
          className="h-12 w-full justify-start gap-3 rounded-2xl px-4 text-destructive hover:bg-destructive/10 hover:text-destructive"
          loading={signOut.isPending}
          onClick={async () => {
            const ok = await confirm({
              title: t('shop.account.signOutTitle'),
              description: t('shop.account.signOutDescription'),
              confirmLabel: t('shop.account.signOut'),
            })
            if (ok) signOut.mutate()
          }}
        >
          {!signOut.isPending && <LogOut aria-hidden />}
          {t('shop.account.signOut')}
        </Button>
      </div>
    </div>
  )
}
