import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from '@tanstack/react-router'
import { ArrowLeft, MessageSquareText, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { LogoMark } from '@/components/shared/logo'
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
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { isApiError, USE_MOCKS } from '@/services/api'
import { useRequestOtp, useVerifyOtp } from '../api/use-customer'
import { uaeMobileLocal } from '../schemas/customer.schema'
import { OtpInput } from './otp-input'

const phoneSchema = z.object({ phone: uaeMobileLocal })
type PhoneInput = z.input<typeof phoneSchema>

/** Phone number → 6-digit code. New numbers get an account on the spot. */
export function SignInPanel({ redirect }: { redirect?: string }) {
  const { t } = useTranslation()
  const { phone: formatPhone } = useLocale()
  const router = useRouter()
  const requestOtp = useRequestOtp()
  const verifyOtp = useVerifyOtp()
  const [request, setRequest] = useState<{ id: string; phone: string; resendAt: number } | null>(
    null,
  )
  const [code, setCode] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const resendIn = request ? Math.max(0, Math.ceil((request.resendAt - now) / 1000)) : 0

  useEffect(() => {
    if (!request) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [request])

  const form = useForm<PhoneInput>({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phone: '' },
  })

  const send = (phone: string) =>
    requestOtp.mutate(`+971${phone}`, {
      onSuccess: (result) => {
        setRequest({
          id: result.requestId,
          phone: `+971${phone}`,
          resendAt: Date.now() + result.resendInSeconds * 1000,
        })
        setNow(Date.now())
        setCode('')
        verifyOtp.reset()
        // The mock API returns the code so the demo works without SMS
        if (result.devCode)
          toast.info(t('shop.auth.devCode', { code: result.devCode }), { duration: 15_000 })
      },
      onError: (error) => {
        if (isApiError(error) && error.code === 'OTP_RATE_LIMITED') {
          const retry = Number(error.details?.retryAfter ?? 30)
          toast.error(t('shop.auth.waitResend', { count: retry }))
          return
        }
        if (isApiError(error) && error.fieldErrors?.phone)
          form.setError('phone', { message: error.fieldErrors.phone })
        else toast.error(getErrorMessage(error))
      },
    })

  const verify = (value: string) => {
    if (!request || value.length !== 6 || verifyOtp.isPending) return
    verifyOtp.mutate(
      { requestId: request.id, code: value },
      {
        onSuccess: (session) => {
          toast.success(
            session.customer.name
              ? t('shop.auth.welcomeBack', { name: session.customer.name.split(' ')[0] })
              : t('shop.auth.welcome'),
          )
          if (redirect) router.history.replace(redirect)
        },
        onError: () => setCode(''),
      },
    )
  }

  const verifyError = verifyOtp.error
  const attemptsLeft =
    isApiError(verifyError) && typeof verifyError.details?.attemptsLeft === 'number'
      ? verifyError.details.attemptsLeft
      : null

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-primary/10">
            {request ? (
              <MessageSquareText className="size-7 text-primary" aria-hidden />
            ) : (
              <LogoMark className="h-8" />
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {request ? t('shop.auth.codeTitle') : t('shop.auth.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {request ? (
              <>
                {t('shop.auth.codeSent')}{' '}
                <span dir="ltr" className="font-medium text-foreground">
                  {formatPhone(request.phone)}
                </span>
              </>
            ) : (
              t('shop.auth.subtitle')
            )}
          </p>
        </div>

        {!request ? (
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((v) => send(v.phone as string))}
              className="space-y-5"
              noValidate
            >
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('shop.auth.phone')}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        placeholder="50 123 4567"
                        dir="ltr"
                        autoFocus
                        className="h-12 rounded-xl ps-16 text-base"
                        leading={
                          <span className="text-base font-medium text-foreground">+971</span>
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" size="xl" className="w-full" loading={requestOtp.isPending}>
                {!requestOtp.isPending && <Smartphone aria-hidden />}
                {t('shop.auth.sendCode')}
              </Button>
              {USE_MOCKS && (
                <p className="rounded-xl bg-info/10 px-3 py-2 text-center text-xs text-info">
                  {t('shop.auth.demoNumbers')}
                </p>
              )}
            </form>
          </Form>
        ) : (
          <div className="space-y-5">
            <OtpInput
              value={code}
              onChange={(v) => {
                setCode(v)
                if (verifyOtp.isError) verifyOtp.reset()
              }}
              onComplete={verify}
              invalid={verifyOtp.isError}
              disabled={verifyOtp.isPending}
              autoFocus
            />
            {verifyOtp.isError && (
              <p role="alert" className="text-center text-sm font-medium text-destructive">
                {getErrorMessage(verifyError)}
                {attemptsLeft != null && (
                  <> {t('shop.auth.attemptsLeft', { count: attemptsLeft })}</>
                )}
              </p>
            )}
            <Button
              size="xl"
              className="w-full"
              onClick={() => verify(code)}
              disabled={code.length !== 6}
              loading={verifyOtp.isPending}
            >
              {t('shop.auth.verify')}
            </Button>
            <div className="flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                onClick={() => {
                  setRequest(null)
                  verifyOtp.reset()
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
                {t('shop.auth.changeNumber')}
              </button>
              <button
                type="button"
                disabled={resendIn > 0 || requestOtp.isPending}
                onClick={() => send(request.phone.replace(/^\+971/, ''))}
                className="min-h-11 rounded-lg px-2 font-medium text-primary disabled:text-muted-foreground"
                aria-live="polite"
              >
                {resendIn > 0
                  ? t('shop.auth.resendIn', { count: resendIn })
                  : t('shop.auth.resend')}
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">{t('shop.auth.guestNote')}</p>
    </div>
  )
}
