import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Eye, ImageIcon } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useOpsMenu } from '@/features/orders/api/use-ops'
import { opsKeys } from '@/features/orders/api/ops-keys'
import { Receipt } from '@/features/receipts/components/receipt'
import { usePermission } from '@/hooks/use-permission'
import { ensureLanguage } from '@/lib/i18n'
import { opsApi } from '@/services/api'
import {
  PAPER_WIDTHS,
  RECEIPT_LANGUAGES,
  RECEIPT_TOGGLES,
  type ReceiptLayout,
  receiptLayoutSchema,
} from '../schemas/system-config.schema'
import { ConfigSectionPage, useSectionForm } from './config-form'

/** A recent paid order to print the preview with (real data reads better than a mock-up). */
function useSampleOrder() {
  const canView = usePermission('orders.view')
  return useQuery({
    queryKey: [...opsKeys.all, 'receipt-sample'],
    queryFn: async ({ signal }) => {
      const page = await opsApi.orders({ page: 1, pageSize: 30 }, signal)
      const paid = page.data.filter((o) => o.payments.length > 0)
      return (
        paid.find((o) => o.items.some((i) => i.modifiers.length > 0) && o.cashier) ??
        paid[0] ??
        page.data[0] ??
        null
      )
    },
    enabled: canView,
    staleTime: 5 * 60_000,
  })
}

function useBothLanguages() {
  return useQuery({
    queryKey: ['i18n', 'both'],
    queryFn: async () => {
      await Promise.all([ensureLanguage('en'), ensureLanguage('ar')])
      return true
    },
    staleTime: Infinity,
  })
}

function ReceiptPreview({ layout }: { layout: ReceiptLayout }) {
  const { t } = useTranslation()
  const menu = useOpsMenu()
  const sample = useSampleOrder()
  const languages = useBothLanguages()
  const ready = menu.isSuccess && sample.isSuccess && languages.isSuccess

  return (
    <Card className="overflow-hidden xl:sticky xl:top-20">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Eye className="size-4 text-muted-foreground" aria-hidden />
          {t('settings.receipt.previewTitle')}
        </CardTitle>
        <CardDescription>
          {t('settings.receipt.previewHint', { width: layout.paperWidth })}
        </CardDescription>
      </CardHeader>
      {/* Keyboard users can scroll a long receipt */}
      <div
        role="region"
        tabIndex={0}
        aria-label={t('settings.receipt.previewTitle')}
        className="max-h-[70dvh] overflow-y-auto bg-muted/60 px-3 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <div
          className="mx-auto w-fit rounded-sm bg-white shadow-elevated"
          data-testid="receipt-designer-preview"
        >
          {ready && sample.data ? (
            <Receipt
              order={sample.data}
              menu={menu.data}
              language={layout.defaultLanguage}
              layout={layout}
            />
          ) : ready ? (
            <p className="w-[72mm] p-6 text-center text-sm text-neutral-600">
              {t('settings.receipt.noSample')}
            </p>
          ) : (
            <div className="w-[72mm] space-y-2 p-4">
              <Skeleton className="mx-auto h-6 w-1/2" />
              <Skeleton className="h-48 w-full" />
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

function ReceiptForm({ value }: { value: ReceiptLayout }) {
  const { t } = useTranslation()
  const { form, disabled, onSubmit, bar } = useSectionForm('receipt', receiptLayoutSchema, value)
  const watched = useWatch({ control: form.control }) as ReceiptLayout
  const layout = { ...value, ...watched }

  const textField = (
    name: 'headerEn' | 'headerAr' | 'footerEn' | 'footerAr',
    lang: 'en' | 'ar',
    max: number,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(`settings.receipt.${name}`)}</FormLabel>
          <FormControl>
            <Input
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              lang={lang}
              maxLength={max}
              disabled={disabled}
              {...field}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Form {...form}>
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="grid gap-6 pb-20 xl:grid-cols-[minmax(0,1fr)_320px]"
        noValidate
      >
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('settings.receipt.paperTitle')}</CardTitle>
              <CardDescription>{t('settings.receipt.paperDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <FormField
                control={form.control}
                name="defaultLanguage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('settings.receipt.language')}</FormLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={disabled}
                      className="grid-cols-3"
                      aria-label={t('settings.receipt.language')}
                    >
                      {RECEIPT_LANGUAGES.map((l) => (
                        <RadioCard key={l} value={l} className="items-center py-2.5 text-sm">
                          {t(`receipts.preview.languages.${l}`)}
                        </RadioCard>
                      ))}
                    </RadioGroup>
                    <FormDescription>{t('settings.receipt.languageHint')}</FormDescription>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="paperWidth"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('settings.receipt.paperWidth')}</FormLabel>
                    <RadioGroup
                      value={String(field.value)}
                      onValueChange={(v) => field.onChange(Number(v))}
                      disabled={disabled}
                      className="grid-cols-2"
                      aria-label={t('settings.receipt.paperWidth')}
                    >
                      {PAPER_WIDTHS.map((w) => (
                        <RadioCard
                          key={w}
                          value={String(w)}
                          className="items-center py-2.5 text-sm"
                        >
                          {t('settings.receipt.mm', { width: w })}
                        </RadioCard>
                      ))}
                    </RadioGroup>
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('settings.receipt.textTitle')}</CardTitle>
              <CardDescription>{t('settings.receipt.textDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {textField('headerEn', 'en', 120)}
              {textField('headerAr', 'ar', 120)}
              {textField('footerEn', 'en', 160)}
              {textField('footerAr', 'ar', 160)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('settings.receipt.fieldsTitle')}</CardTitle>
              <CardDescription>{t('settings.receipt.fieldsDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {RECEIPT_TOGGLES.map((name) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between gap-3 space-y-0 rounded-lg border px-3 py-2.5">
                        <FormLabel className="font-normal">
                          {t(`settings.receipt.toggles.${name}`)}
                        </FormLabel>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            disabled={disabled}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                ))}
              </div>
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <ImageIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {t('settings.receipt.logoNote')}{' '}
                  <Link to="/settings/profile" className="font-medium text-primary hover:underline">
                    {t('settings.tabs.profile')}
                  </Link>
                </span>
              </p>
            </CardContent>
          </Card>
        </div>

        <ReceiptPreview layout={layout} />
        {bar}
      </form>
    </Form>
  )
}

export function ReceiptDesignerPage() {
  return (
    <ConfigSectionPage section="receipt" sections={3}>
      {(value) => <ReceiptForm value={value} />}
    </ConfigSectionPage>
  )
}
