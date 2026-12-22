import {
  Bell,
  ChefHat,
  Download,
  Inbox,
  Mail,
  Plus,
  Receipt,
  Search,
  Settings2,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { LogoLockup, LogoMark } from '@/components/shared/logo'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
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
  SheetTrigger,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { useLocale } from '@/hooks/use-locale'
import { cn } from '@/lib/utils'
import { ColorRamp, TokenGrid } from './color-palette'

const SECTIONS = [
  'brand',
  'colors',
  'typography',
  'buttons',
  'inputs',
  'badges',
  'cards',
  'tables',
  'overlays',
  'feedback',
] as const

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section id={`ds-${id}`} aria-labelledby={`ds-${id}-title`} className="scroll-mt-24 space-y-5">
      <div className="space-y-1 border-b pb-3">
        <h2 id={`ds-${id}-title`} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function Specimen({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className={cn('flex flex-wrap items-center gap-3', className)}>{children}</div>
    </div>
  )
}

export function DesignPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const confirm = useConfirm()
  const [loading, setLoading] = useState(false)

  const roleCards = [
    { swatch: 'bg-primary', title: t('design.roles.primary'), body: t('design.roles.primaryBody') },
    { swatch: 'bg-gold', title: t('design.roles.gold'), body: t('design.roles.goldBody') },
    {
      swatch: 'bg-brand-gradient',
      title: t('design.roles.loop'),
      body: t('design.roles.loopBody'),
    },
    { swatch: 'bg-foreground', title: t('design.roles.ink'), body: t('design.roles.inkBody') },
    {
      swatch:
        'bg-[conic-gradient(hsl(var(--success))_0_25%,hsl(var(--warning))_0_50%,hsl(var(--destructive))_0_75%,hsl(var(--info))_0)]',
      title: t('design.roles.status'),
      body: t('design.roles.statusBody'),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('design.title')}
        description={t('design.description')}
        breadcrumbs={[{ label: t('nav.design') }]}
      >
        <nav aria-label={t('design.contents')} className="flex flex-wrap gap-1.5">
          {SECTIONS.map((s) => (
            <a
              key={s}
              href={`#ds-${s}`}
              className="rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-soft transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {t(`design.sections.${s}`)}
            </a>
          ))}
        </nav>
      </PageHeader>

      <div className="space-y-14 pb-10">
        {/* ─── Brand ─── */}
        <Section
          id="brand"
          title={t('design.sections.brand')}
          description={t('design.brandDescription')}
        >
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="relative grid min-h-64 place-items-center overflow-hidden rounded-2xl bg-[hsl(250_22%_5%)] p-8">
              <div
                className="absolute -start-20 -top-20 size-72 rounded-full bg-[hsl(var(--loop-from)/0.3)] blur-[90px]"
                aria-hidden
              />
              <div
                className="absolute -bottom-24 -end-16 size-72 rounded-full bg-[hsl(var(--loop-to)/0.3)] blur-[90px]"
                aria-hidden
              />
              <LogoLockup className="relative w-64" />
            </div>
            <div className="grid grid-rows-2 gap-4">
              <div className="flex items-center justify-center gap-6 rounded-2xl border bg-white p-6">
                <LogoMark className="h-14" />
                <LogoMark className="h-8" />
                <LogoMark className="h-5" />
              </div>
              <div className="flex items-center justify-center gap-6 rounded-2xl border bg-[hsl(250_22%_5%)] p-6">
                <LogoMark className="h-14" />
                <LogoMark className="h-8" />
                <LogoMark className="h-5" />
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {roleCards.map((r) => (
              <div key={r.title} className="rounded-xl border bg-card p-4 shadow-soft">
                <span className={cn('mb-3 block h-2 w-12 rounded-full', r.swatch)} aria-hidden />
                <p className="text-sm font-semibold">{r.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{r.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ─── Colors ─── */}
        <Section
          id="colors"
          title={t('design.sections.colors')}
          description={t('design.colorsDescription')}
        >
          <ColorRamp name="brand" label={t('design.palette.brand')} />
          <ColorRamp name="gold" label={t('design.palette.gold')} />
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('design.palette.gradient')}</p>
            <div className="h-14 rounded-xl bg-brand-gradient shadow-soft" />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('design.palette.semantic')}</p>
            <TokenGrid
              swatches={[
                {
                  token: 'primary',
                  on: 'primary-foreground',
                  label: t('design.tokens.primary'),
                  usage: t('design.tokens.primaryUsage'),
                },
                {
                  token: 'gold',
                  on: 'gold-foreground',
                  label: t('design.tokens.gold'),
                  usage: t('design.tokens.goldUsage'),
                },
                {
                  token: 'background',
                  on: 'foreground',
                  label: t('design.tokens.background'),
                  usage: t('design.tokens.backgroundUsage'),
                },
                {
                  token: 'card',
                  on: 'card-foreground',
                  label: t('design.tokens.card'),
                  usage: t('design.tokens.cardUsage'),
                },
                {
                  token: 'muted',
                  on: 'muted-foreground',
                  label: t('design.tokens.muted'),
                  usage: t('design.tokens.mutedUsage'),
                },
                {
                  token: 'foreground',
                  on: 'background',
                  label: t('design.tokens.foreground'),
                  usage: t('design.tokens.foregroundUsage'),
                },
                {
                  token: 'border',
                  label: t('design.tokens.border'),
                  usage: t('design.tokens.borderUsage'),
                },
                {
                  token: 'sidebar',
                  on: 'sidebar-foreground',
                  label: t('design.tokens.sidebar'),
                  usage: t('design.tokens.sidebarUsage'),
                },
              ]}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('design.palette.status')}</p>
            <TokenGrid
              swatches={[
                {
                  token: 'success',
                  on: 'success-foreground',
                  label: t('design.tokens.success'),
                  usage: t('design.tokens.successUsage'),
                },
                {
                  token: 'warning',
                  on: 'warning-foreground',
                  label: t('design.tokens.warning'),
                  usage: t('design.tokens.warningUsage'),
                },
                {
                  token: 'destructive',
                  on: 'destructive-foreground',
                  label: t('design.tokens.destructive'),
                  usage: t('design.tokens.destructiveUsage'),
                },
                {
                  token: 'info',
                  on: 'info-foreground',
                  label: t('design.tokens.info'),
                  usage: t('design.tokens.infoUsage'),
                },
              ]}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('design.palette.charts')}</p>
            <p className="text-xs text-muted-foreground">{t('design.palette.chartsHint')}</p>
            <TokenGrid
              className="lg:grid-cols-5"
              swatches={[1, 2, 3, 4, 5].map((n) => ({
                token: `chart-${n}`,
                label: t('design.tokens.chart', { n }),
              }))}
            />
          </div>
        </Section>

        {/* ─── Typography ─── */}
        <Section
          id="typography"
          title={t('design.sections.typography')}
          description={t('design.typographyDescription')}
        >
          <Card>
            <CardContent className="divide-y p-0">
              {[
                { label: 'Display · 36/600', className: 'text-4xl font-semibold tracking-tight' },
                { label: 'H1 · 24/600', className: 'text-2xl font-semibold tracking-tight' },
                { label: 'H2 · 18/600', className: 'text-lg font-semibold' },
                { label: 'Body · 14/400', className: 'text-sm' },
                { label: 'Caption · 12/400', className: 'text-xs text-muted-foreground' },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-baseline sm:gap-6"
                >
                  <span
                    className="w-36 shrink-0 font-mono text-[11px] text-muted-foreground"
                    dir="ltr"
                  >
                    {row.label}
                  </span>
                  <span className={row.className}>{t('design.sample')}</span>
                </div>
              ))}
              <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1 font-mono text-[11px] text-muted-foreground">Inter · EN</p>
                  <p
                    lang="en"
                    dir="ltr"
                    className="text-xl font-semibold"
                    style={{ fontFamily: "'Inter Variable', sans-serif" }}
                  >
                    Apex Aora Restaurant
                  </p>
                </div>
                <div>
                  <p className="mb-1 font-mono text-[11px] text-muted-foreground">
                    IBM Plex Sans Arabic · AR
                  </p>
                  <p
                    lang="ar"
                    dir="rtl"
                    className="text-xl font-semibold"
                    style={{ fontFamily: "'IBM Plex Sans Arabic', sans-serif" }}
                  >
                    مطعم أبكس أورا
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-baseline gap-6 px-5 py-4">
                <span className="num text-2xl font-semibold">{locale.currency(1250)}</span>
                <span className="num text-sm">{locale.date(new Date())}</span>
                <span className="num text-sm">{locale.dateTime(new Date())}</span>
                <span className="text-sm">
                  <Kbd>Ctrl</Kbd> <Kbd>K</Kbd>
                </span>
              </div>
            </CardContent>
          </Card>
        </Section>

        {/* ─── Buttons ─── */}
        <Section id="buttons" title={t('design.sections.buttons')}>
          <Card>
            <CardContent className="space-y-6 p-6">
              <Specimen label={t('design.variants')}>
                <Button>{t('design.primary')}</Button>
                <Button variant="secondary">{t('design.secondary')}</Button>
                <Button variant="outline">{t('design.outline')}</Button>
                <Button variant="soft">{t('design.soft')}</Button>
                <Button variant="ghost">{t('design.ghost')}</Button>
                <Button variant="link">{t('design.link')}</Button>
                <Button variant="destructive">
                  <Trash2 />
                  {t('common.delete')}
                </Button>
              </Specimen>
              <Specimen label={t('design.sizes')}>
                <Button size="sm">{t('design.small')}</Button>
                <Button>{t('design.default')}</Button>
                <Button size="lg">{t('design.large')}</Button>
                <Button size="xl" className="bg-brand-gradient hover:opacity-95">
                  <Sparkles />
                  {t('design.hero')}
                </Button>
              </Specimen>
              <Specimen label={t('design.states')}>
                <Button
                  loading={loading}
                  onClick={() => {
                    setLoading(true)
                    setTimeout(() => setLoading(false), 1500)
                  }}
                >
                  {t('design.clickToLoad')}
                </Button>
                <Button disabled>{t('design.disabled')}</Button>
                <Button variant="outline" size="icon" aria-label={t('design.settings')}>
                  <Settings2 />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={t('notifications.title')}>
                  <Bell />
                </Button>
                <Button variant="outline">
                  <Download />
                  {t('table.export')}
                </Button>
              </Specimen>
            </CardContent>
          </Card>
        </Section>

        {/* ─── Inputs ─── */}
        <Section id="inputs" title={t('design.sections.inputs')}>
          <Card>
            <CardContent className="grid gap-6 p-6 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ds-email">{t('users.fields.email')}</Label>
                <Input
                  id="ds-email"
                  type="email"
                  dir="ltr"
                  placeholder="name@apexaora.ae"
                  leading={<Mail />}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ds-search">{t('table.search')}</Label>
                <Input id="ds-search" placeholder={t('table.search')} leading={<Search />} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ds-invalid">{t('design.invalidField')}</Label>
                <Input id="ds-invalid" aria-invalid defaultValue="hello@" dir="ltr" />
                <p className="text-[13px] font-medium text-destructive">{t('validation.email')}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ds-select">{t('users.fields.role')}</Label>
                <Select defaultValue="manager">
                  <SelectTrigger id="ds-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manager">{t('design.sampleRoles.manager')}</SelectItem>
                    <SelectItem value="cashier">{t('design.sampleRoles.cashier')}</SelectItem>
                    <SelectItem value="waiter">{t('design.sampleRoles.waiter')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="ds-notes">{t('design.notes')}</Label>
                <Textarea id="ds-notes" rows={2} placeholder={t('design.notesPlaceholder')} />
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox defaultChecked /> {t('design.checked')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked="indeterminate" /> {t('design.indeterminate')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Switch defaultChecked /> {t('design.switch')}
                </label>
              </div>
              <RadioGroup defaultValue="dine" className="flex flex-wrap gap-5">
                {['dine', 'takeaway', 'delivery'].map((v) => (
                  <label key={v} className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value={v} /> {t(`design.channels.${v}`)}
                  </label>
                ))}
              </RadioGroup>
            </CardContent>
          </Card>
        </Section>

        {/* ─── Badges ─── */}
        <Section id="badges" title={t('design.sections.badges')}>
          <Card>
            <CardContent className="space-y-5 p-6">
              <Specimen label={t('design.variants')}>
                <Badge>{t('design.default')}</Badge>
                <Badge variant="brand">{t('design.primary')}</Badge>
                <Badge variant="gold">
                  <Sparkles />
                  {t('design.premium')}
                </Badge>
                <Badge variant="secondary">{t('design.secondary')}</Badge>
                <Badge variant="outline">{t('design.outline')}</Badge>
                <Badge variant="muted">{t('design.muted')}</Badge>
              </Specimen>
              <Specimen label={t('design.status')}>
                <Badge variant="success" dot>
                  {t('common.active')}
                </Badge>
                <Badge variant="warning" dot>
                  {t('design.pending')}
                </Badge>
                <Badge variant="destructive" dot>
                  {t('design.failed')}
                </Badge>
                <Badge variant="info" dot>
                  {t('design.new')}
                </Badge>
                <Badge variant="muted" dot>
                  {t('common.inactive')}
                </Badge>
              </Specimen>
              <Specimen label={t('design.rolesAvatars')}>
                <RoleBadge color="violet" name={t('design.sampleRoles.owner')} />
                <RoleBadge color="blue" name={t('design.sampleRoles.manager')} />
                <RoleBadge color="emerald" name={t('design.sampleRoles.cashier')} />
                <RoleBadge color="amber" name={t('design.sampleRoles.waiter')} />
                <UserAvatar name="Sara Haddad" size="sm" status="active" />
                <UserAvatar name="Rahul Menon" size="md" />
                <UserAvatar name="Layla Nasser" size="lg" status="inactive" />
              </Specimen>
            </CardContent>
          </Card>
        </Section>

        {/* ─── Cards ─── */}
        <Section id="cards" title={t('design.sections.cards')}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t('dashboard.kpi.sales')}
              value={locale.currency(48250)}
              icon={Receipt}
              delta={12.4}
            />
            <StatCard
              label={t('dashboard.kpi.orders')}
              value={locale.number(386)}
              icon={ShoppingBag}
              delta={-3.1}
            />
            <StatCard
              label={t('dashboard.kpi.guests')}
              value={locale.number(912)}
              icon={Users}
              delta={6.8}
            />
            <StatCard label={t('dashboard.kpi.sales')} value="" loading />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('design.cardTitle')}</CardTitle>
                <CardDescription>{t('design.cardDescription')}</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {t('design.cardBody')}
              </CardContent>
              <CardFooter className="justify-end gap-2">
                <Button variant="outline">{t('common.cancel')}</Button>
                <Button>{t('common.saveChanges')}</Button>
              </CardFooter>
            </Card>
            <Card className="relative overflow-hidden border-gold/30">
              <div className="absolute inset-x-0 top-0 h-1 bg-gold-gradient" aria-hidden />
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ChefHat className="size-4 text-gold-text" aria-hidden />
                  {t('design.featuredTitle')}
                </CardTitle>
                <CardDescription>{t('design.featuredDescription')}</CardDescription>
              </CardHeader>
              <CardContent>
                <Badge variant="gold">{t('design.premium')}</Badge>
              </CardContent>
            </Card>
          </div>
        </Section>

        {/* ─── Tables ─── */}
        <Section
          id="tables"
          title={t('design.sections.tables')}
          description={t('design.tablesDescription')}
        >
          <div className="overflow-hidden rounded-xl border bg-card shadow-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t('users.fields.name')}</TableHead>
                  <TableHead>{t('users.fields.role')}</TableHead>
                  <TableHead>{t('users.fields.status')}</TableHead>
                  <TableHead className="text-end">{t('design.amount')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[
                  {
                    name: 'Sara Haddad',
                    role: 'blue' as const,
                    roleKey: 'manager',
                    active: true,
                    amount: 1250,
                  },
                  {
                    name: 'Rahul Menon',
                    role: 'emerald' as const,
                    roleKey: 'cashier',
                    active: true,
                    amount: 842.5,
                  },
                  {
                    name: 'Maria Santos',
                    role: 'amber' as const,
                    roleKey: 'waiter',
                    active: false,
                    amount: 310,
                  },
                ].map((row) => (
                  <TableRow key={row.name}>
                    <TableCell>
                      <span className="flex items-center gap-2.5 font-medium">
                        <UserAvatar name={row.name} size="sm" />
                        {row.name}
                      </span>
                    </TableCell>
                    <TableCell>
                      <RoleBadge color={row.role} name={t(`design.sampleRoles.${row.roleKey}`)} />
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.active ? 'success' : 'muted'} dot>
                        {row.active ? t('common.active') : t('common.inactive')}
                      </Badge>
                    </TableCell>
                    <TableCell className="num text-end">{locale.currency(row.amount)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="hover:bg-transparent">
                  {[40, 24, 16, 20].map((w, i) => (
                    <TableCell key={i}>
                      <Skeleton className="h-4" style={{ width: `${w * 4}px` }} />
                    </TableCell>
                  ))}
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </Section>

        {/* ─── Overlays ─── */}
        <Section
          id="overlays"
          title={t('design.sections.overlays')}
          description={t('design.overlaysDescription')}
        >
          <Card>
            <CardContent className="flex flex-wrap gap-3 p-6">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">{t('design.openDialog')}</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t('design.dialogTitle')}</DialogTitle>
                    <DialogDescription>{t('design.dialogDescription')}</DialogDescription>
                  </DialogHeader>
                  <Input placeholder={t('design.notesPlaceholder')} />
                  <DialogFooter>
                    <Button>{t('common.done')}</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline">{t('design.openDrawer')}</Button>
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>{t('design.drawerTitle')}</SheetTitle>
                    <SheetDescription>{t('design.drawerDescription')}</SheetDescription>
                  </SheetHeader>
                  <SheetBody className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Skeleton key={i} className="h-12 w-full" />
                    ))}
                  </SheetBody>
                  <SheetFooter>
                    <Button>{t('common.done')}</Button>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
              <Button
                variant="outline"
                onClick={() =>
                  void confirm({
                    title: t('design.confirmTitle'),
                    description: t('design.confirmDescription'),
                    confirmLabel: t('common.delete'),
                    destructive: true,
                  })
                }
              >
                {t('design.openConfirm')}
              </Button>
              <Button variant="outline" onClick={() => toast.success(t('design.toastSuccess'))}>
                {t('design.toastSuccessButton')}
              </Button>
              <Button variant="outline" onClick={() => toast.error(t('design.toastError'))}>
                {t('design.toastErrorButton')}
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  void toast.promise(new Promise((r) => setTimeout(r, 1400)), {
                    loading: t('design.toastLoading'),
                    success: t('design.toastSuccess'),
                    error: t('design.toastError'),
                  })
                }
              >
                {t('design.toastPromiseButton')}
              </Button>
            </CardContent>
          </Card>
        </Section>

        {/* ─── Feedback ─── */}
        <Section
          id="feedback"
          title={t('design.sections.feedback')}
          description={t('design.feedbackDescription')}
        >
          <Tabs defaultValue="empty">
            <TabsList>
              <TabsTrigger value="empty">{t('design.empty')}</TabsTrigger>
              <TabsTrigger value="error">{t('design.error')}</TabsTrigger>
              <TabsTrigger value="loading">{t('design.loading')}</TabsTrigger>
            </TabsList>
            <TabsContent value="empty">
              <Card>
                <EmptyState
                  icon={Inbox}
                  title={t('design.emptyTitle')}
                  description={t('design.emptyDescription')}
                  action={
                    <Button>
                      <Plus />
                      {t('design.emptyAction')}
                    </Button>
                  }
                />
              </Card>
            </TabsContent>
            <TabsContent value="error">
              <Card>
                <ErrorState onRetry={() => toast.info(t('design.retrying'))} />
              </Card>
            </TabsContent>
            <TabsContent value="loading">
              <Card className="space-y-3 p-6">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-24 w-full" />
              </Card>
            </TabsContent>
          </Tabs>
        </Section>
      </div>
    </>
  )
}
