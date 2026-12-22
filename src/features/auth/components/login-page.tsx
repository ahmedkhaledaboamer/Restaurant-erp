import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, Mail } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { LanguageSwitcher, ThemeToggle } from '@/components/layout/preference-toggles'
import { Logo, LogoMark } from '@/components/shared/logo'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { getErrorMessage } from '@/lib/errors'
import { SHOW_DEMO_CREDENTIALS } from '@/services/api/config'
import { useLogin } from '../api/use-auth'
import { type LoginFormValues, loginSchema } from '../schemas/auth.schema'
import { AuthBrandPanel } from './auth-brand-panel'
import { DemoCredentials } from './demo-credentials'

export function LoginPage({ redirect }: { redirect?: string }) {
  const { t } = useTranslation()
  const [showPassword, setShowPassword] = useState(false)
  const login = useLogin(redirect)

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: true },
  })

  const onSubmit = form.handleSubmit((values) => login.mutate(values))

  // One screen, no page scroll: the form column scrolls on its own only on very short screens.
  return (
    <div className="grid h-dvh overflow-hidden bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      <div className="relative flex min-h-0 flex-col overflow-y-auto">
        <div
          className="pointer-events-none absolute inset-x-0 -top-56 mx-auto size-[560px] rounded-full bg-primary/10 blur-[130px]"
          aria-hidden
        />
        <header className="relative flex items-center justify-between px-6 py-4 sm:px-10">
          <Logo className="lg:invisible" />
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </header>

        <main className="relative flex flex-1 items-center justify-center px-6 py-4 sm:px-10">
          <div className="w-full max-w-[400px] animate-fade-in-up space-y-7 [@media(max-height:760px)]:space-y-5">
            <div className="space-y-1.5">
              <div className="mb-5 hidden size-12 place-items-center rounded-2xl bg-card shadow-card ring-1 ring-border lg:[@media(min-height:880px)]:grid">
                <LogoMark className="h-5" />
              </div>
              <h1 className="text-[30px] font-semibold leading-tight tracking-tight">
                {t('auth.login.title')}
              </h1>
              <p className="text-sm text-muted-foreground">{t('auth.login.subtitle')}</p>
            </div>

            {login.isError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-3.5 text-sm text-destructive animate-in fade-in-0 slide-in-from-top-1"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{getErrorMessage(login.error)}</span>
              </div>
            )}

            <Form {...form}>
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('auth.login.email')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="email"
                          autoComplete="username"
                          inputMode="email"
                          dir="ltr"
                          placeholder="name@apexaora.ae"
                          leading={<Mail />}
                          className="h-11 rounded-xl"
                          autoFocus
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('auth.login.password')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          dir="ltr"
                          placeholder="••••••••"
                          leading={<KeyRound />}
                          className="h-11 rounded-xl"
                          trailing={
                            <button
                              type="button"
                              onClick={() => setShowPassword((s) => !s)}
                              className="grid size-8 place-items-center rounded-md transition-colors hover:bg-accent hover:text-foreground"
                              aria-label={
                                showPassword
                                  ? t('auth.login.hidePassword')
                                  : t('auth.login.showPassword')
                              }
                              aria-pressed={showPassword}
                            >
                              {showPassword ? <EyeOff /> : <Eye />}
                            </button>
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex items-center justify-between gap-3">
                  <FormField
                    control={form.control}
                    name="remember"
                    render={({ field }) => (
                      <FormItem className="flex-row items-center gap-2.5 space-y-0">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(v) => field.onChange(Boolean(v))}
                          />
                        </FormControl>
                        <FormLabel className="cursor-pointer font-normal text-muted-foreground">
                          {t('auth.login.remember')}
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                  <button
                    type="button"
                    className="shrink-0 text-[13px] font-medium text-primary hover:underline"
                    onClick={() => toast.info(t('auth.login.forgotHint'))}
                  >
                    {t('auth.login.forgot')}
                  </button>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="h-11 w-full rounded-xl text-[15px] shadow-lg shadow-primary/25"
                  loading={login.isPending}
                >
                  {t('auth.login.submit')}
                  <ArrowRight className="rtl:-scale-x-100" />
                </Button>
              </form>
            </Form>

            <div className="space-y-4">
              <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <Separator className="flex-1" />
                {t('common.or')}
                <Separator className="flex-1" />
              </div>

              <Button variant="outline" size="lg" className="h-11 w-full rounded-xl" asChild>
                <Link to="/pin" search={{ redirect }}>
                  <KeyRound />
                  {t('auth.login.pinLogin')}
                </Link>
              </Button>
            </div>

            {SHOW_DEMO_CREDENTIALS && (
              <DemoCredentials
                onPick={(email, password) => {
                  form.setValue('email', email, { shouldValidate: true })
                  form.setValue('password', password, { shouldValidate: true })
                }}
              />
            )}
          </div>
        </main>

        <footer className="relative px-6 pb-4 text-center text-xs text-muted-foreground sm:px-10 lg:hidden">
          © {new Date().getFullYear()} {t('app.company')}
        </footer>
      </div>
      <AuthBrandPanel />
    </div>
  )
}
