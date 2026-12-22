import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi } from '@tanstack/react-router'
import {
  ChartLine,
  Coins,
  Crown,
  Gift,
  Medal,
  Pause,
  Pencil,
  Play,
  Plus,
  TicketPercent,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ColumnChart } from '@/components/back-office/charts'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { RowActions } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Form, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  SectionTitle,
  SelectField,
  SwitchField,
  TextField,
} from '@/features/employees/components/form-fields'
import { BlockSkeleton } from '@/features/employees/components/people-shared'
import { LoyaltyProgramSection } from '@/features/settings/components/loyalty-program-section'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { isApiError } from '@/services/api'
import {
  useDeletePromo,
  useLoyaltySummary,
  usePromos,
  usePromoStats,
  useSavePromo,
  useTogglePromo,
} from '../api/use-loyalty'
import {
  type AdminPromo,
  PROMO_CHANNELS,
  type PromoFormValues,
  type PromoPayload,
  type PromoStatus,
  promoFormSchema,
} from '../schemas/loyalty.schema'

const routeApi = getRouteApi('/_app/loyalty')
const ORDER_TYPES = ['dineIn', 'pickup', 'delivery'] as const
const PROMO_VARIANT: Record<PromoStatus, 'success' | 'info' | 'muted' | 'warning' | 'destructive'> =
  {
    active: 'success',
    scheduled: 'info',
    expired: 'muted',
    paused: 'warning',
    exhausted: 'destructive',
  }

export function LoyaltyPage() {
  const { t } = useTranslation()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const tab = search.tab === 'promos' ? 'promos' : 'program'
  const [editor, setEditor] = useState<{ open: boolean; promo: AdminPromo | null }>({
    open: false,
    promo: null,
  })

  return (
    <>
      <PageHeader
        title={t('nav.loyalty')}
        description={t('crm.loyalty.description')}
        breadcrumbs={[{ label: t('nav.groups.customers') }, { label: t('nav.loyalty') }]}
        actions={
          tab === 'promos' && (
            <Can permission="loyalty.create">
              <Button onClick={() => setEditor({ open: true, promo: null })}>
                <Plus />
                {t('crm.promos.new')}
              </Button>
            </Can>
          )
        }
      />
      <Tabs value={tab} onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}>
        <TabsList className="mb-4">
          <TabsTrigger value="program">
            <Gift className="size-4" aria-hidden />
            {t('crm.loyalty.tabs.program')}
          </TabsTrigger>
          <TabsTrigger value="promos">
            <TicketPercent className="size-4" aria-hidden />
            {t('crm.loyalty.tabs.promos')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="program">{tab === 'program' && <ProgramTab />}</TabsContent>
        <TabsContent value="promos">
          {tab === 'promos' && (
            <PromosTab
              onEdit={(promo) => setEditor({ open: true, promo })}
              onNew={() => setEditor({ open: true, promo: null })}
            />
          )}
        </TabsContent>
      </Tabs>
      <PromoEditor
        open={editor.open}
        promo={editor.promo}
        onOpenChange={(open) => setEditor((e) => ({ ...e, open }))}
      />
    </>
  )
}

function ProgramTab() {
  const { t } = useTranslation()
  const locale = useLocale()
  const summary = useLoyaltySummary()
  const s = summary.data
  return (
    <div className="space-y-6">
      {summary.isError ? (
        <ErrorState compact error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            loading={!s}
            label={t('crm.loyalty.members')}
            value={s ? locale.number(s.members) : '—'}
            icon={UsersRound}
            footer={
              s ? (
                <span className="flex gap-3">
                  <span className="flex items-center gap-1">
                    <Medal className="size-3" aria-hidden /> {t('crm.tiers.silver')}{' '}
                    {locale.number(s.tiers.silver ?? 0)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Crown className="size-3 text-gold" aria-hidden /> {t('crm.tiers.gold')}{' '}
                    {locale.number(s.tiers.gold ?? 0)}
                  </span>
                </span>
              ) : undefined
            }
          />
          <StatCard
            loading={!s}
            label={t('crm.loyalty.pointsOutstanding')}
            value={s ? locale.number(s.pointsOutstanding) : '—'}
            icon={Coins}
          />
          <StatCard
            loading={!s}
            label={t('crm.loyalty.liability')}
            value={s ? locale.currency(s.liability) : '—'}
            footer={t('crm.loyalty.liabilityHint')}
          />
          <StatCard
            loading={!s}
            label={t('crm.loyalty.thisMonth')}
            value={s ? `+${locale.number(s.earnedThisMonth)}` : '—'}
            footer={
              s
                ? t('crm.loyalty.redeemed', { points: locale.number(s.redeemedThisMonth) })
                : undefined
            }
          />
        </div>
      )}
      <LoyaltyProgramSection />
    </div>
  )
}

function PromosTab({ onEdit, onNew }: { onEdit: (p: AdminPromo) => void; onNew: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const promos = usePromos()
  const toggle = useTogglePromo()
  const remove = useDeletePromo()
  const [statsCode, setStatsCode] = useState<string | null>(null)
  if (promos.isError)
    return <ErrorState error={promos.error} onRetry={() => void promos.refetch()} />
  if (!promos.data) return <BlockSkeleton rows={6} />
  if (!promos.data.length)
    return (
      <EmptyState
        icon={TicketPercent}
        title={t('crm.promos.emptyTitle')}
        description={t('crm.promos.emptyDescription')}
        action={
          <Can permission="loyalty.create">
            <Button onClick={onNew}>
              <Plus />
              {t('crm.promos.new')}
            </Button>
          </Can>
        }
      />
    )
  return (
    <>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="p-3 text-start">{t('crm.promos.code')}</th>
                <th className="p-3 text-start">{t('crm.promos.discount')}</th>
                <th className="p-3 text-start">{t('crm.promos.usage')}</th>
                <th className="p-3 text-end">{t('crm.promos.revenue')}</th>
                <th className="p-3 text-start">{t('crm.promos.validity')}</th>
                <th className="p-3 text-start">{t('crm.fields.status')}</th>
                <th className="p-3">
                  <span className="sr-only">{t('common.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {promos.data.map((p) => (
                <tr
                  key={p.code}
                  className="cursor-pointer border-t hover:bg-muted/40"
                  onClick={() => setStatsCode(p.code)}
                >
                  <td className="p-3">
                    <div className="font-mono font-semibold">{p.code}</div>
                    <div className="max-w-64 truncate text-xs text-muted-foreground">
                      {locale.pick(p.descriptionEn, p.descriptionAr)}
                    </div>
                  </td>
                  <td className="num p-3">
                    {p.type === 'percent' ? `${p.value}%` : locale.currency(p.value)}
                    {p.minOrder > 0 && (
                      <div className="text-xs text-muted-foreground">
                        {t('crm.promos.minOrderShort', { amount: locale.currency(p.minOrder) })}
                      </div>
                    )}
                  </td>
                  <td className="num p-3">
                    {locale.number(p.usage.uses)}
                    {p.maxUses != null && (
                      <span className="text-muted-foreground"> / {locale.number(p.maxUses)}</span>
                    )}
                    <div className="text-xs text-muted-foreground">
                      {p.channels.map((c) => t(`crm.promos.channels.${c}`)).join(' · ')}
                    </div>
                  </td>
                  <td className="num p-3 text-end">{locale.currency(p.usage.revenue)}</td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {p.startsAt ? locale.date(p.startsAt) : t('crm.promos.now')} →{' '}
                    {p.expiresAt ? locale.date(p.expiresAt) : t('crm.promos.noExpiry')}
                  </td>
                  <td className="p-3">
                    <Badge variant={PROMO_VARIANT[p.status]} dot>
                      {t(`crm.promos.status.${p.status}`)}
                    </Badge>
                  </td>
                  <td className="p-3 text-end" onClick={(e) => e.stopPropagation()}>
                    <RowActions
                      label={t('common.actions')}
                      actions={[
                        {
                          label: t('crm.promos.stats'),
                          icon: ChartLine,
                          onSelect: () => setStatsCode(p.code),
                        },
                        {
                          label: t('common.edit'),
                          icon: Pencil,
                          permission: 'loyalty.edit',
                          onSelect: () => onEdit(p),
                        },
                        {
                          label: p.active ? t('crm.promos.pause') : t('crm.promos.resume'),
                          icon: p.active ? Pause : Play,
                          permission: 'loyalty.edit',
                          onSelect: () => toggle.mutate({ code: p.code, active: !p.active }),
                        },
                        {
                          label: t('common.delete'),
                          icon: Trash2,
                          permission: 'loyalty.delete',
                          destructive: true,
                          separator: true,
                          onSelect: async () => {
                            const ok = await confirm({
                              title: t('crm.promos.deleteTitle', { code: p.code }),
                              description: p.usage.uses ? t('crm.promos.deleteUsed') : undefined,
                              confirmLabel: t('common.delete'),
                              destructive: true,
                            })
                            if (ok) remove.mutate(p.code)
                          },
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">{t('crm.promos.checkoutNote')}</p>
      <PromoStatsSheet code={statsCode} onClose={() => setStatsCode(null)} />
    </>
  )
}

function PromoStatsSheet({ code, onClose }: { code: string | null; onClose: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const stats = usePromoStats(code)
  const s = stats.data
  return (
    <Sheet open={code !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="font-mono">{code}</SheetTitle>
          <SheetDescription>
            {s ? locale.pick(s.promo.descriptionEn, s.promo.descriptionAr) : t('common.loading')}
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="space-y-4">
          {stats.isError ? (
            <ErrorState compact error={stats.error} onRetry={() => void stats.refetch()} />
          ) : !s ? (
            <BlockSkeleton rows={6} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <StatCard label={t('crm.promos.uses')} value={locale.number(s.promo.usage.uses)} />
                <StatCard
                  label={t('crm.promos.customers')}
                  value={locale.number(s.promo.usage.customers)}
                />
                <StatCard
                  label={t('crm.promos.discountGiven')}
                  value={locale.currency(s.promo.usage.discountGiven)}
                />
                <StatCard
                  label={t('crm.promos.revenue')}
                  value={locale.currency(s.promo.usage.revenue)}
                />
              </div>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">{t('crm.promos.dailyUses')}</CardTitle>
                </CardHeader>
                <CardContent>
                  {s.daily.some((d) => d.uses > 0) ? (
                    <ColumnChart
                      label={t('crm.promos.dailyUses')}
                      height={180}
                      data={s.daily.map((d) => ({
                        key: d.date,
                        label: locale.date(`${d.date}T12:00:00Z`).replace(/,? \d{4}$/, ''),
                        value: d.uses,
                      }))}
                      format={(n) => locale.number(n)}
                    />
                  ) : (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      {t('crm.promos.noUses')}
                    </p>
                  )}
                </CardContent>
              </Card>
              {s.topCustomers.length > 0 && (
                <div>
                  <SectionTitle>{t('crm.promos.topCustomers')}</SectionTitle>
                  <ul className="mt-2 divide-y rounded-lg border text-sm">
                    {s.topCustomers.map((c, i) => (
                      <li key={i} className="flex justify-between p-2.5">
                        <span>{c.name}</span>
                        <span className="num text-muted-foreground">
                          {t('crm.profile.couponUses', { count: c.uses })} ·{' '}
                          {locale.currency(c.discount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

const toDate = (iso: string | null) =>
  iso ? new Date(Date.parse(iso) + 4 * 3_600_000).toISOString().slice(0, 10) : ''

const toValues = (p: AdminPromo | null): PromoFormValues => ({
  code: p?.code ?? '',
  type: p?.type ?? 'percent',
  value: p?.value ?? 10,
  minOrder: p?.minOrder ?? 0,
  maxDiscount: p?.maxDiscount ?? null,
  startsAt: toDate(p?.startsAt ?? null),
  expiresAt: toDate(p?.expiresAt ?? null),
  orderTypes: p?.orderTypes ?? [...ORDER_TYPES],
  channels: p?.channels ?? ['web', 'app', 'pos'],
  maxUses: p?.maxUses ?? null,
  perCustomerLimit: p?.perCustomerLimit ?? null,
  descriptionEn: p?.descriptionEn ?? '',
  descriptionAr: p?.descriptionAr ?? '',
  active: p?.active ?? true,
})

function PromoEditor({
  open,
  promo,
  onOpenChange,
}: {
  open: boolean
  promo: AdminPromo | null
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const can = usePermissions()
  const save = useSavePromo()
  const form = useForm<PromoFormValues, unknown, PromoPayload>({
    resolver: zodResolver(promoFormSchema),
    defaultValues: toValues(promo),
  })
  useEffect(() => {
    if (open) form.reset(toValues(promo))
  }, [open, promo, form])
  const type = form.watch('type')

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
      await save.mutateAsync({ code: promo?.code ?? null, payload })
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors)
        for (const [field, message] of Object.entries(error.fieldErrors))
          form.setError(field as keyof PromoFormValues, { message })
    }
  })
  const nullableNumber = (
    name: 'maxDiscount' | 'maxUses' | 'perCustomerLimit',
    label: string,
    hint?: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder={t('crm.promos.unlimited')}
            value={field.value == null ? '' : String(field.value)}
            onChange={(e) => field.onChange(e.target.value === '' ? null : Number(e.target.value))}
            aria-label={label}
          />
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
  const checkboxes = <K extends 'orderTypes' | 'channels'>(
    name: K,
    values: readonly string[],
    label: (v: string) => string,
    title: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => {
        const list = (field.value ?? []) as string[]
        return (
          <FormItem>
            <FormLabel>{title}</FormLabel>
            <div className="flex flex-wrap gap-4 pt-1">
              {values.map((v) => (
                <label key={v} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={list.includes(v)}
                    onCheckedChange={(c) =>
                      field.onChange(c ? [...list, v] : list.filter((x) => x !== v))
                    }
                  />
                  {label(v)}
                </label>
              ))}
            </div>
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
  const editable = promo ? can('loyalty.edit') : can('loyalty.create')

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {promo ? t('crm.promos.editTitle', { code: promo.code }) : t('crm.promos.createTitle')}
          </SheetTitle>
          <SheetDescription>{t('crm.promos.formDescription')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody>
              <fieldset disabled={!editable} className="space-y-6">
                <section className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      control={form.control}
                      name="code"
                      label={t('crm.promos.code')}
                      dir="ltr"
                      required
                      description={t('crm.promos.codeHint')}
                    />
                    <SelectField
                      control={form.control}
                      name="type"
                      label={t('crm.promos.type')}
                      options={[
                        { value: 'percent', label: t('crm.promos.types.percent') },
                        { value: 'fixed', label: t('crm.promos.types.fixed') },
                      ]}
                    />
                    <TextField
                      control={form.control}
                      name="value"
                      label={t('crm.promos.value')}
                      type="number"
                      inputMode="decimal"
                      prefix={type === 'percent' ? '%' : 'AED'}
                      required
                    />
                    <TextField
                      control={form.control}
                      name="minOrder"
                      label={t('crm.promos.minOrder')}
                      type="number"
                      inputMode="decimal"
                      prefix="AED"
                    />
                    {type === 'percent' &&
                      nullableNumber(
                        'maxDiscount',
                        t('crm.promos.maxDiscount'),
                        t('crm.promos.maxDiscountHint'),
                      )}
                  </div>
                  <TextField
                    control={form.control}
                    name="descriptionEn"
                    label={t('crm.promos.descriptionEn')}
                    dir="ltr"
                    required
                  />
                  <TextField
                    control={form.control}
                    name="descriptionAr"
                    label={t('crm.promos.descriptionAr')}
                    dir="rtl"
                    required
                  />
                </section>
                <section className="space-y-4">
                  <SectionTitle>{t('crm.promos.rules')}</SectionTitle>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      control={form.control}
                      name="startsAt"
                      label={t('crm.promos.startsAt')}
                      type="date"
                    />
                    <TextField
                      control={form.control}
                      name="expiresAt"
                      label={t('crm.promos.expiresAt')}
                      type="date"
                    />
                    {nullableNumber('maxUses', t('crm.promos.maxUses'))}
                    {nullableNumber('perCustomerLimit', t('crm.promos.perCustomerLimit'))}
                  </div>
                  {checkboxes(
                    'channels',
                    PROMO_CHANNELS,
                    (v) => t(`crm.promos.channels.${v}`),
                    t('crm.promos.channelsLabel'),
                  )}
                  {checkboxes(
                    'orderTypes',
                    ORDER_TYPES,
                    (v) => t(`shop.orderType.${v}`),
                    t('crm.promos.orderTypes'),
                  )}
                  <SwitchField
                    control={form.control}
                    name="active"
                    label={t('crm.promos.activeLabel')}
                    description={t('crm.promos.activeHint')}
                  />
                </section>
              </fieldset>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => void requestClose()}>
                {t('common.cancel')}
              </Button>
              {editable && (
                <Button type="submit" loading={save.isPending}>
                  {promo ? t('common.saveChanges') : t('crm.promos.create')}
                </Button>
              )}
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
