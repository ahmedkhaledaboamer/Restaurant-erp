import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import {
  Bookmark,
  CalendarClock,
  ChevronRight,
  FileSearch,
  MoonStar,
  Search,
  Star,
  Trash2,
} from 'lucide-react'
import { useAppDispatch } from '@/app/hooks'
import { setActiveBranch } from '@/app/ui-slice'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { usePermissions } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'
import {
  reportPrefs,
  type ReportSchedule,
  type SavedReportView,
  useReportPrefs,
} from '../lib/report-store'
import { type AnyReport, AREA_ICONS, findReport, REPORT_AREAS, REPORTS } from '../lib/registry'
import type { ReportArea } from '../schemas/report-search'
import { type ReportFormatter, useReportCtx } from './use-report-ctx'

const routeApi = getRouteApi('/_app/reports/')

/** /reports — the report library: grouped by area, searchable, with favourites, views and schedules. */
export function ReportsLibraryPage() {
  const x = useReportCtx()
  const { t } = x
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const can = usePermissions()
  const prefs = useReportPrefs()

  const allowed = REPORTS.filter((r) => !r.permission || can(r.permission))
  const q = (search.q ?? '').trim().toLowerCase()
  const matches = (r: AnyReport) =>
    !q ||
    [t(`rep.r.${r.id}.title`), t(`rep.r.${r.id}.desc`), t(`rep.area.${r.area}`)].some((s) =>
      s.toLowerCase().includes(q),
    )
  const list = allowed.filter(
    (r) =>
      matches(r) &&
      (!search.area ||
        (search.area === 'favourites' ? prefs.favourites.includes(r.id) : r.area === search.area)),
  )
  const browsing = !q && !search.area
  const favourites = allowed.filter((r) => prefs.favourites.includes(r.id))
  const views = prefs.views.filter((v) => allowed.some((r) => r.id === v.reportId))
  const schedules = prefs.schedules.filter((s) => allowed.some((r) => r.id === s.reportId))
  const areas = REPORT_AREAS.filter((a) => allowed.some((r) => r.area === a))

  const setFilter = (patch: { q?: string; area?: ReportArea | 'favourites' }) =>
    void navigate({ search: (cur) => ({ ...cur, ...patch }), replace: true })

  return (
    <>
      <PageHeader title={t('rep.title')} description={t('rep.library.description')} />

      <Link
        to="/reports/end-of-day"
        className="group mb-6 flex items-center gap-4 rounded-xl border bg-gradient-to-br from-primary/10 via-card to-gold/10 p-4 shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <MoonStar className="size-6" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t('rep.eod.title')}</span>
          <span className="block text-sm text-muted-foreground">{t('rep.eod.cardHint')}</span>
        </span>
        <ChevronRight
          className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
          aria-hidden
        />
      </Link>

      <div className="mb-6 space-y-3">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            className="ps-9"
            placeholder={t('rep.library.search')}
            aria-label={t('rep.library.search')}
            value={search.q ?? ''}
            onChange={(e) => setFilter({ q: e.target.value || undefined })}
          />
        </div>
        <div
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
          role="group"
          aria-label={t('rep.library.areas')}
        >
          <Chip active={!search.area} onClick={() => setFilter({ area: undefined })}>
            {t('rep.library.all')}
          </Chip>
          <Chip
            active={search.area === 'favourites'}
            onClick={() => setFilter({ area: 'favourites' })}
          >
            <Star className="size-3.5" aria-hidden />
            {t('rep.library.favourites')}
          </Chip>
          {areas.map((a) => {
            const Icon = AREA_ICONS[a]
            return (
              <Chip key={a} active={search.area === a} onClick={() => setFilter({ area: a })}>
                <Icon className="size-3.5" aria-hidden />
                {t(`rep.area.${a}`)}
              </Chip>
            )
          })}
        </div>
      </div>

      {browsing && (favourites.length > 0 || views.length > 0 || schedules.length > 0) && (
        <div className="mb-8 grid gap-6 lg:grid-cols-3">
          {favourites.length > 0 && (
            <MiniList title={t('rep.library.favourites')} icon={Star}>
              {favourites.map((r) => (
                <li key={r.id}>
                  <Link
                    to="/reports/$reportId"
                    params={{ reportId: r.id }}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-muted/60"
                  >
                    <r.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate">{t(`rep.r.${r.id}.title`)}</span>
                  </Link>
                </li>
              ))}
            </MiniList>
          )}
          {views.length > 0 && (
            <MiniList title={t('rep.views.title')} icon={Bookmark}>
              {views.map((v) => (
                <ViewRow key={v.id} view={v} x={x} />
              ))}
            </MiniList>
          )}
          {schedules.length > 0 && (
            <MiniList title={t('rep.schedule.listTitle')} icon={CalendarClock}>
              {schedules.map((s) => (
                <ScheduleRow key={s.id} schedule={s} x={x} />
              ))}
            </MiniList>
          )}
        </div>
      )}

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={search.area === 'favourites' && !q ? Star : FileSearch}
            title={t(
              search.area === 'favourites' && !q
                ? 'rep.library.noFavourites'
                : 'rep.library.noMatches',
            )}
            description={t(
              search.area === 'favourites' && !q
                ? 'rep.library.noFavouritesHint'
                : 'rep.library.noMatchesHint',
            )}
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {REPORT_AREAS.map((area) => {
            const items = list.filter((r) => r.area === area)
            if (!items.length) return null
            const Icon = AREA_ICONS[area]
            return (
              <section key={area} aria-labelledby={`rep-area-${area}`}>
                <h2
                  id={`rep-area-${area}`}
                  className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  <Icon className="size-4" aria-hidden />
                  {t(`rep.area.${area}`)}
                  <Badge variant="secondary" className="num font-normal">
                    {items.length}
                  </Badge>
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((r) => (
                    <ReportCard key={r.id} report={r} favourite={prefs.favourites.includes(r.id)} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function ReportCard({ report, favourite }: { report: AnyReport; favourite: boolean }) {
  const x = useReportCtx()
  const Icon = report.icon
  const title = x.t(`rep.r.${report.id}.title`)
  return (
    <Card className="group relative flex items-start gap-3 p-4 transition-colors hover:border-primary/40">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 pe-8">
        <Link
          to="/reports/$reportId"
          params={{ reportId: report.id }}
          className="font-medium after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {title}
        </Link>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
          {x.t(`rep.r.${report.id}.desc`)}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="absolute end-2 top-2 z-10 size-8"
        aria-pressed={favourite}
        aria-label={x.t(favourite ? 'rep.library.unfavouriteNamed' : 'rep.library.favouriteNamed', {
          name: title,
        })}
        onClick={() => reportPrefs.toggleFavourite(report.id)}
      >
        <Star
          className={cn('size-4', favourite ? 'fill-gold text-gold' : 'text-muted-foreground')}
          aria-hidden
        />
      </Button>
    </Card>
  )
}

function MiniList({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: typeof Star
  children: React.ReactNode
}) {
  return (
    <Card className="overflow-hidden">
      <h2 className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        {title}
      </h2>
      <ul className="max-h-64 divide-y overflow-y-auto">{children}</ul>
    </Card>
  )
}

function periodLabel(x: ReportFormatter, p: SavedReportView['params']) {
  if (p.range === 'custom' && p.from && p.to) return `${x.f.date(p.from)} – ${x.f.date(p.to)}`
  return x.t(`dash.range.${p.range}`)
}

function ViewRow({ view, x }: { view: SavedReportView; x: ReportFormatter }) {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const report = findReport(view.reportId)
  if (!report) return null
  const open = () => {
    if (report.branch !== false) dispatch(setActiveBranch(view.params.branchId))
    void navigate({
      to: '/reports/$reportId',
      params: { reportId: view.reportId },
      search: { range: view.params.range as never, from: view.params.from, to: view.params.to },
    })
  }
  return (
    <li className="flex items-center gap-2 px-4 py-2 text-sm">
      <button
        type="button"
        onClick={open}
        className="min-w-0 flex-1 rounded text-start hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="block truncate font-medium">{view.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {x.t(`rep.r.${view.reportId}.title`)} · {periodLabel(x, view.params)} ·{' '}
          {x.branchName(view.params.branchId)}
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        aria-label={x.t('rep.views.delete', { name: view.name })}
        onClick={() => reportPrefs.removeView(view.id)}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </li>
  )
}

function ScheduleRow({ schedule: s, x }: { schedule: ReportSchedule; x: ReportFormatter }) {
  const when =
    s.frequency === 'daily'
      ? x.t('rep.schedule.everyDay', { time: s.time })
      : s.frequency === 'weekly'
        ? x.t('rep.schedule.everyWeek', { day: x.t(`rep.weekdays.${s.day}`), time: s.time })
        : x.t('rep.schedule.everyMonth', { day: s.day, time: s.time })
  const title = x.t(`rep.r.${s.reportId}.title`)
  return (
    <li className="flex items-center gap-2 px-4 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{title}</div>
        <div className="truncate text-xs text-muted-foreground">
          {when} · {x.t(`rep.schedule.formats.${s.format}`)} ·{' '}
          {x.t(`rep.schedule.channels.${s.channel}`)} ·{' '}
          {x.t('rep.schedule.recipientsCount', { count: s.recipients.length })}
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        aria-label={x.t('rep.schedule.delete', { name: title })}
        onClick={() => reportPrefs.removeSchedule(s.id)}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </li>
  )
}
