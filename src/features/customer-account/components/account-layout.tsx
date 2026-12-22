import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi, Link, Outlet, useRouter } from '@tanstack/react-router'
import { Gift, MapPin, Receipt, UserRound } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppSelector } from '@/app/hooks'
import { Badge } from '@/components/ui/badge'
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
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { useUpdateCustomerProfile } from '../api/use-customer'
import { type Customer, profileFormSchema } from '../schemas/customer.schema'
import { selectCustomer } from '../slice'
import { SignInPanel } from './sign-in-panel'

const route = getRouteApi('/_shop/account')

const TABS = [
  { to: '/account', icon: UserRound, label: 'shop.account.tabs.profile', exact: true },
  { to: '/account/orders', icon: Receipt, label: 'shop.account.tabs.orders' },
  { to: '/account/addresses', icon: MapPin, label: 'shop.account.tabs.addresses' },
  { to: '/account/loyalty', icon: Gift, label: 'shop.account.tabs.loyalty' },
] as const

export function AccountLayout() {
  const { t } = useTranslation()
  const { redirect } = route.useSearch()
  const customer = useAppSelector(selectCustomer)
  useDocumentTitle(customer ? t('shop.account.title') : t('shop.auth.title'))

  if (!customer) return <SignInPanel redirect={redirect} />
  if (!customer.name) return <CompleteProfile customer={customer} redirect={redirect} />

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <AccountHeader customer={customer} />
      <nav
        aria-label={t('shop.account.title')}
        className="scrollbar-none -mx-4 mt-6 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            activeOptions={{ exact: 'exact' in tab }}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
            activeProps={{ className: 'bg-foreground !text-background hover:bg-foreground' }}
          >
            <tab.icon className="size-4" aria-hidden />
            {t(tab.label)}
          </Link>
        ))}
      </nav>
      <div className="mt-6">
        <Outlet />
      </div>
    </div>
  )
}

function AccountHeader({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  const { phone, number } = useLocale()
  const gold = customer.tier === 'gold'
  const initials = customer.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
  return (
    <div className="flex items-center gap-4">
      <span
        className={cn(
          'grid size-16 shrink-0 place-items-center rounded-2xl text-xl font-bold text-white shadow-card',
          gold ? 'bg-gold-gradient text-gold-foreground' : 'bg-brand-gradient',
        )}
        aria-hidden
      >
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold tracking-tight">{customer.name}</h1>
        <p className="text-sm text-muted-foreground" dir="ltr">
          <span className="inline-block">{phone(customer.phone)}</span>
        </p>
      </div>
      <Link
        to="/account/loyalty"
        className="flex shrink-0 flex-col items-end gap-1 rounded-xl p-2 hover:bg-accent"
      >
        <Badge variant={gold ? 'gold' : 'muted'}>{t(`shop.loyalty.tier.${customer.tier}`)}</Badge>
        <span className="text-sm font-semibold tabular-nums">
          {t('shop.loyalty.pointsShort', { value: number(customer.points) })}
        </span>
      </Link>
    </div>
  )
}

/** First sign-in with a new number: ask for a name before anything else. */
function CompleteProfile({ customer, redirect }: { customer: Customer; redirect?: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const update = useUpdateCustomerProfile()
  const form = useForm({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name: '', email: '', language: customer.language },
  })
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">{t('shop.account.completeTitle')}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{t('shop.account.completeSubtitle')}</p>
        <Form {...form}>
          <form
            noValidate
            className="mt-6 space-y-4"
            onSubmit={form.handleSubmit((values) =>
              update.mutate(values, {
                onSuccess: () => {
                  toast.success(t('shop.auth.welcome'))
                  if (redirect) router.history.replace(redirect)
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
                    <Input
                      {...field}
                      autoComplete="name"
                      autoFocus
                      className="h-12 rounded-xl text-base"
                    />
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
            <Button type="submit" size="xl" className="w-full" loading={update.isPending}>
              {t('shop.account.continue')}
            </Button>
          </form>
        </Form>
      </div>
    </div>
  )
}
