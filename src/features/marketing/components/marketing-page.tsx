import { zodResolver } from '@hookform/resolvers/zod'
import {
  Braces,
  Mail,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  MousePointerClick,
  Plus,
  Send,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { FilterBar, type FilterState } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useSegments } from '@/features/customers/api/use-customers'
import {
  filtersToSegment,
  segmentToFilters,
  useCustomerFilters,
} from '@/features/customers/components/customer-shared'
import { SectionTitle, TextField } from '@/features/employees/components/form-fields'
import { BlockSkeleton } from '@/features/employees/components/people-shared'
import { usePromos } from '@/features/loyalty/api/use-loyalty'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { isApiError } from '@/services/api'
import {
  useAudience,
  useCampaigns,
  useCreateCampaign,
  useDeleteCampaign,
  useSendCampaign,
} from '../api/use-campaigns'
import {
  CAMPAIGN_CHANNELS,
  type Campaign,
  type CampaignChannel,
  type CampaignFormValues,
  type CampaignPayload,
  campaignFormSchema,
  renderTemplate,
  TEMPLATE_VARIABLES,
} from '../schemas/campaign.schema'

const CHANNEL_ICON: Record<CampaignChannel, typeof Mail> = {
  whatsapp: MessageCircle,
  sms: MessageSquareText,
  email: Mail,
}
const NONE = '__none__'
const CUSTOM = '__custom__'
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0)

export function MarketingPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const campaigns = useCampaigns()
  const [builderOpen, setBuilderOpen] = useState(false)
  const sent = (campaigns.data ?? []).filter((c) => c.status === 'sent')
  const totals = sent.reduce(
    (s, c) => ({
      delivered: s.delivered + c.stats.delivered,
      opened: s.opened + c.stats.opened,
      clicked: s.clicked + c.stats.clicked,
    }),
    { delivered: 0, opened: 0, clicked: 0 },
  )
  const loading = campaigns.isPending

  return (
    <>
      <PageHeader
        title={t('nav.marketing')}
        description={t('crm.marketing.description')}
        breadcrumbs={[{ label: t('nav.groups.customers') }, { label: t('nav.marketing') }]}
        actions={
          <Can permission={['customers.edit', 'loyalty.edit']} mode="any">
            <Button onClick={() => setBuilderOpen(true)}>
              <Plus />
              {t('crm.marketing.new')}
            </Button>
          </Can>
        }
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          loading={loading}
          label={t('crm.marketing.stats.sent')}
          value={sent.length}
          icon={Megaphone}
        />
        <StatCard
          loading={loading}
          label={t('crm.marketing.stats.delivered')}
          value={locale.number(totals.delivered)}
          icon={Send}
        />
        <StatCard
          loading={loading}
          label={t('crm.marketing.stats.openRate')}
          value={locale.percent(pct(totals.opened, totals.delivered) / 100)}
          icon={UsersRound}
        />
        <StatCard
          loading={loading}
          label={t('crm.marketing.stats.clickRate')}
          value={locale.percent(pct(totals.clicked, totals.delivered) / 100)}
          icon={MousePointerClick}
        />
      </div>
      {campaigns.isError ? (
        <ErrorState error={campaigns.error} onRetry={() => void campaigns.refetch()} />
      ) : !campaigns.data ? (
        <BlockSkeleton rows={6} />
      ) : !campaigns.data.length ? (
        <EmptyState
          icon={Megaphone}
          title={t('crm.marketing.emptyTitle')}
          description={t('crm.marketing.emptyDescription')}
          action={
            <Button onClick={() => setBuilderOpen(true)}>
              <Plus />
              {t('crm.marketing.new')}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {campaigns.data.map((c) => (
            <CampaignCard key={c.id} campaign={c} />
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-muted-foreground">{t('crm.marketing.integrationNote')}</p>
      <CampaignBuilder open={builderOpen} onOpenChange={setBuilderOpen} />
    </>
  )
}

function CampaignCard({ campaign: c }: { campaign: Campaign }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const segments = useSegments()
  const send = useSendCampaign()
  const remove = useDeleteCampaign()
  const Icon = CHANNEL_ICON[c.channel]
  const segment = segments.data?.find((s) => s.id === c.segmentId)
  const bars = [
    { key: 'delivered', value: c.stats.delivered, of: c.stats.sent },
    { key: 'opened', value: c.stats.opened, of: c.stats.delivered },
    { key: 'clicked', value: c.stats.clicked, of: c.stats.delivered },
  ] as const
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-semibold">{c.name}</h3>
              <Badge
                variant={
                  c.status === 'sent' ? 'success' : c.status === 'scheduled' ? 'info' : 'muted'
                }
                dot
              >
                {t(`crm.marketing.status.${c.status}`)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {t(`crm.marketing.channels.${c.channel}`)} ·{' '}
              {segment
                ? locale.pick(segment.nameEn, segment.nameAr)
                : t('crm.marketing.customAudience')}{' '}
              · {t('crm.marketing.recipients', { count: c.stats.audience })}
              {c.promoCode && (
                <>
                  {' · '}
                  <span className="font-mono">{c.promoCode}</span>
                </>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {c.sentAt
                ? t('crm.marketing.sentAt', { at: locale.dateTime(c.sentAt) })
                : c.scheduledFor
                  ? t('crm.marketing.scheduledFor', { at: locale.dateTime(c.scheduledFor) })
                  : t('crm.marketing.createdBy', {
                      name: c.createdBy.name,
                      at: locale.date(c.createdAt),
                    })}
            </p>
          </div>
        </div>
        <p className="line-clamp-2 rounded-md bg-muted px-3 py-2 text-xs">
          {locale.pick(c.templateEn, c.templateAr)}
        </p>
        {c.status === 'sent' ? (
          <div className="grid grid-cols-3 gap-3">
            {bars.map((b) => (
              <div key={b.key}>
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>{t(`crm.marketing.metrics.${b.key}`)}</span>
                  <span className="num">{pct(b.value, b.of)}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${pct(b.value, b.of)}%` }}
                  />
                </div>
                <div className="num mt-0.5 text-xs font-medium">{locale.number(b.value)}</div>
              </div>
            ))}
          </div>
        ) : (
          <Can permission={['customers.edit', 'loyalty.edit']} mode="any">
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  const ok = await confirm({
                    title: t('crm.marketing.deleteTitle', { name: c.name }),
                    confirmLabel: t('common.delete'),
                    destructive: true,
                  })
                  if (ok) remove.mutate(c.id)
                }}
              >
                <Trash2 />
                {t('common.delete')}
              </Button>
              <Button
                size="sm"
                loading={send.isPending}
                onClick={async () => {
                  const ok = await confirm({
                    title: t('crm.marketing.sendTitle', { name: c.name }),
                    description: t('crm.marketing.sendDescription', { count: c.stats.audience }),
                    confirmLabel: t('crm.marketing.sendNow'),
                  })
                  if (ok) send.mutate(c.id)
                }}
              >
                <Send />
                {t('crm.marketing.sendNow')}
              </Button>
            </div>
          </Can>
        )}
      </CardContent>
    </Card>
  )
}

const DEFAULTS: CampaignFormValues = {
  name: '',
  segmentId: 'seg_inactive30',
  filters: { inactiveDays: '30' },
  channel: 'whatsapp',
  subject: '',
  templateEn:
    'Hi {{name}}, we miss you! You have {{points}} points waiting. Use code {{code}} for a treat on your next visit.',
  templateAr:
    'مرحبًا {{name}}، اشتقنا إليك! لديك {{points}} نقطة بانتظارك. استخدم الكود {{code}} في زيارتك القادمة.',
  promoCode: null,
  sendMode: 'now',
  scheduledFor: '',
}

function CampaignBuilder({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const segments = useSegments()
  const promos = usePromos()
  const filterDefs = useCustomerFilters()
  const create = useCreateCampaign()
  const form = useForm<CampaignFormValues, unknown, CampaignPayload>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: DEFAULTS,
  })
  useEffect(() => {
    if (open) form.reset(DEFAULTS)
  }, [open, form])
  const segmentId = form.watch('segmentId')
  const filters = form.watch('filters')
  const channel = form.watch('channel')
  const sendMode = form.watch('sendMode')
  const promoCode = form.watch('promoCode')
  const templateEn = form.watch('templateEn')
  const templateAr = form.watch('templateAr')
  const [filterState, setFilterState] = useState<FilterState>({})
  const audience = useAudience(filters)
  const activeRef = useRef<'templateEn' | 'templateAr'>('templateEn')
  const sample = audience.data?.sample[0]
  const vars = useMemo(
    () => ({
      name: sample?.name.split(' ')[0] ?? 'Layla',
      points: sample?.points ?? 120,
      tier: sample ? t(`crm.tiers.${sample.tier}`) : t('crm.tiers.silver'),
      code: promoCode ?? '—',
    }),
    [sample, promoCode, t],
  )

  const requestClose = async () => {
    if (form.formState.isDirty) {
      const ok = await confirm({
        title: t('common.discardTitle'),
        description: t('common.discardDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      if (!ok) return
    }
    onOpenChange(false)
  }
  const onSubmit = form.handleSubmit(async (payload) => {
    try {
      await create.mutateAsync(payload)
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors)
        for (const [field, message] of Object.entries(error.fieldErrors))
          form.setError(field as keyof CampaignFormValues, { message })
    }
  })
  const insertVariable = (v: string) => {
    const field = activeRef.current
    const el = document.getElementById(`campaign-${field}`) as HTMLTextAreaElement | null
    const value = form.getValues(field)
    const pos = el?.selectionStart ?? value.length
    form.setValue(field, `${value.slice(0, pos)}{{${v}}}${value.slice(pos)}`, { shouldDirty: true })
  }

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{t('crm.marketing.builderTitle')}</SheetTitle>
          <SheetDescription>{t('crm.marketing.builderDescription')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody className="space-y-6">
              <TextField
                control={form.control}
                name="name"
                label={t('crm.marketing.name')}
                required
              />
              <section className="space-y-3">
                <SectionTitle>{t('crm.marketing.audience')}</SectionTitle>
                <Select
                  value={segmentId ?? CUSTOM}
                  onValueChange={(v) => {
                    if (v === CUSTOM) {
                      form.setValue('segmentId', null, { shouldDirty: true })
                      setFilterState(segmentToFilters(filters, filterDefs))
                      return
                    }
                    const seg = segments.data?.find((s) => s.id === v)
                    form.setValue('segmentId', v, { shouldDirty: true })
                    form.setValue('filters', seg?.filters ?? {}, { shouldDirty: true })
                  }}
                >
                  <SelectTrigger aria-label={t('crm.marketing.audience')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {segments.data?.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {locale.pick(s.nameEn, s.nameAr)} · {locale.number(s.count)}
                      </SelectItem>
                    ))}
                    <SelectItem value={CUSTOM}>{t('crm.marketing.customAudience')}</SelectItem>
                  </SelectContent>
                </Select>
                {segmentId === null && (
                  <FilterBar
                    filters={filterDefs}
                    value={filterState}
                    onChange={(next) => {
                      setFilterState(next)
                      form.setValue('filters', filtersToSegment(next), { shouldDirty: true })
                    }}
                  />
                )}
                <div className="rounded-lg border p-3" aria-live="polite">
                  {audience.isPending ? (
                    <Skeleton className="h-5 w-40" />
                  ) : audience.isError ? (
                    <p className="text-sm text-destructive">{t('crm.marketing.audienceError')}</p>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-sm">
                        <UsersRound className="size-4 text-primary" aria-hidden />
                        <span className="num font-semibold">
                          {locale.number(audience.data?.count ?? 0)}
                        </span>
                        <span className="text-muted-foreground">{t('crm.marketing.optedIn')}</span>
                      </div>
                      {!!audience.data?.sample.length && (
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {audience.data.sample.map((s) => s.name).join(' · ')}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </section>
              <section className="space-y-3">
                <SectionTitle>{t('crm.marketing.channel')}</SectionTitle>
                <FormField
                  control={form.control}
                  name="channel"
                  render={({ field }) => (
                    <FormItem>
                      <RadioGroup
                        value={field.value}
                        onValueChange={field.onChange}
                        className="grid grid-cols-3 gap-2"
                      >
                        {CAMPAIGN_CHANNELS.map((ch) => {
                          const Icon = CHANNEL_ICON[ch]
                          return (
                            <RadioCard key={ch} value={ch}>
                              <span className="flex items-center gap-2">
                                <Icon className="size-4" aria-hidden />
                                {t(`crm.marketing.channels.${ch}`)}
                              </span>
                            </RadioCard>
                          )
                        })}
                      </RadioGroup>
                    </FormItem>
                  )}
                />
                {channel === 'email' && (
                  <TextField
                    control={form.control}
                    name="subject"
                    label={t('crm.marketing.subject')}
                    required
                  />
                )}
              </section>
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SectionTitle>{t('crm.marketing.message')}</SectionTitle>
                  <div className="flex flex-wrap items-center gap-1">
                    <Braces className="size-3.5 text-muted-foreground" aria-hidden />
                    {TEMPLATE_VARIABLES.map((v) => (
                      <Button
                        key={v}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 font-mono text-xs"
                        onClick={() => insertVariable(v)}
                      >
                        {`{{${v}}}`}
                      </Button>
                    ))}
                  </div>
                </div>
                {(['templateEn', 'templateAr'] as const).map((name) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>
                          {name === 'templateEn'
                            ? t('crm.marketing.templateEn')
                            : t('crm.marketing.templateAr')}
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            id={`campaign-${name}`}
                            dir={name === 'templateEn' ? 'ltr' : 'rtl'}
                            rows={3}
                            onFocus={() => {
                              activeRef.current = name
                            }}
                          />
                        </FormControl>
                        <div className="flex justify-between text-[11px] text-muted-foreground">
                          <span>
                            {channel === 'sms' &&
                              field.value.length > 160 &&
                              t('crm.marketing.smsParts', {
                                count: Math.ceil(field.value.length / 153),
                              })}
                          </span>
                          <span className="num">{field.value.length}</span>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
                <FormItem>
                  <FormLabel>{t('crm.marketing.promo')}</FormLabel>
                  <Select
                    value={promoCode ?? NONE}
                    onValueChange={(v) =>
                      form.setValue('promoCode', v === NONE ? null : v, { shouldDirty: true })
                    }
                  >
                    <SelectTrigger aria-label={t('crm.marketing.promo')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{t('crm.marketing.noPromo')}</SelectItem>
                      {promos.data
                        ?.filter((p) => p.status === 'active' || p.status === 'scheduled')
                        .map((p) => (
                          <SelectItem key={p.code} value={p.code}>
                            <span className="font-mono">{p.code}</span> ·{' '}
                            {locale.pick(p.descriptionEn, p.descriptionAr)}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </FormItem>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['en', templateEn],
                      ['ar', templateAr],
                    ] as const
                  ).map(([lng, tpl]) => (
                    <div
                      key={lng}
                      className="rounded-xl bg-success/10 p-3"
                      dir={lng === 'ar' ? 'rtl' : 'ltr'}
                    >
                      <div className="mb-1 text-[10px] font-medium uppercase text-muted-foreground">
                        {t('crm.marketing.preview')} · {lng.toUpperCase()}
                      </div>
                      <p className="whitespace-pre-wrap text-sm">{renderTemplate(tpl, vars)}</p>
                    </div>
                  ))}
                </div>
              </section>
              <section className="space-y-3">
                <SectionTitle>{t('crm.marketing.delivery')}</SectionTitle>
                <FormField
                  control={form.control}
                  name="sendMode"
                  render={({ field }) => (
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className="grid grid-cols-3 gap-2"
                    >
                      {(['now', 'later', 'draft'] as const).map((m) => (
                        <RadioCard key={m} value={m}>
                          {t(`crm.marketing.sendModes.${m}`)}
                        </RadioCard>
                      ))}
                    </RadioGroup>
                  )}
                />
                {sendMode === 'later' && (
                  <FormField
                    control={form.control}
                    name="scheduledFor"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>{t('crm.marketing.scheduledAt')}</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} className={cn('w-64')} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </section>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => void requestClose()}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                loading={create.isPending}
                disabled={!audience.data?.count && sendMode === 'now'}
              >
                {sendMode === 'now' ? <Send /> : null}
                {t(`crm.marketing.submit.${sendMode}`)}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
