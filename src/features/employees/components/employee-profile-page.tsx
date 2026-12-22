import { getRouteApi, Link } from '@tanstack/react-router'
import { FilePlus2, IdCard, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { useDeleteDocument, useEmployee, useEmployeeOverview } from '../api/use-employees'
import { ALERT_DOCUMENTS, type EmployeeDocument, salaryTotal } from '../schemas/employee.schema'
import { DocumentDialog } from './document-dialog'
import { EmployeeFormDrawer } from './employee-form-drawer'
import {
  BlockSkeleton,
  dubaiTime,
  EmployeeStatusBadge,
  ExpiryBadge,
  InfoList,
  Initials,
  todayDubai,
  useBranchNames,
  useDuration,
} from './people-shared'

const routeApi = getRouteApi('/_app/employees/$employeeId')
const TABS = ['overview', 'documents', 'attendance', 'leaves', 'payroll'] as const

const daysUntil = (date: string | null) =>
  date
    ? Math.round(
        (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayDubai()}T00:00:00Z`)) / 86_400_000,
      )
    : null

export function EmployeeProfilePage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const can = usePermissions()
  const confirm = useConfirm()
  const { employeeId } = routeApi.useParams()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const tab = TABS.includes(search.tab as (typeof TABS)[number]) ? String(search.tab) : 'overview'
  const employee = useEmployee(employeeId)
  const overview = useEmployeeOverview(employeeId)
  const removeDoc = useDeleteDocument()
  const duration = useDuration()
  const { branchName } = useBranchNames()
  const [editOpen, setEditOpen] = useState(false)
  const [doc, setDoc] = useState<EmployeeDocument | 'new' | null>(null)

  if (employee.isError)
    return <ErrorState error={employee.error} onRetry={() => void employee.refetch()} />
  if (!employee.data)
    return (
      <div className="space-y-4">
        <BlockSkeleton rows={2} />
        <BlockSkeleton rows={6} />
      </div>
    )

  const e = employee.data
  const o = overview.data
  const docs = [...e.documents].sort((a, b) =>
    (a.expiresAt ?? '9').localeCompare(b.expiresAt ?? '9'),
  )

  return (
    <>
      <PageHeader
        title={e.name}
        description={`${e.code} · ${t(`hr.jobTitles.${e.jobTitle}`)} · ${branchName(e.branchId)}`}
        leading={<Initials name={e.name} className="size-12 text-base" />}
        breadcrumbs={[
          { label: t('nav.groups.people') },
          { label: t('nav.employees'), to: '/employees' },
          { label: e.name },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <EmployeeStatusBadge status={e.status} />
            <Can permission="employees.edit">
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil />
                {t('common.edit')}
              </Button>
            </Can>
          </div>
        }
      />

      <Tabs
        value={tab}
        onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}
        className="space-y-4"
      >
        <TabsList>
          {TABS.map((k) => (
            <TabsTrigger key={k} value={k}>
              {t(`hr.profile.tabs.${k}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('hr.employees.sectionProfile')}</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoList
                items={[
                  {
                    label: t('hr.fields.phone'),
                    value: <span className="ltr-content num">{locale.phone(e.phone)}</span>,
                  },
                  {
                    label: t('hr.fields.email'),
                    value: e.email && <span className="ltr-content">{e.email}</span>,
                  },
                  {
                    label: t('hr.fields.nationality'),
                    value: t(`hr.nationalities.${e.nationality}`),
                  },
                  { label: t('hr.fields.gender'), value: t(`hr.gender.${e.gender}`) },
                  {
                    label: t('hr.fields.birthDate'),
                    value: e.birthDate && locale.date(e.birthDate),
                  },
                  { label: t('hr.fields.hireDate'), value: locale.date(e.hireDate) },
                  { label: t('hr.fields.department'), value: t(`hr.departments.${e.department}`) },
                  {
                    label: t('hr.fields.systemUser'),
                    value: e.userName ?? t('hr.employees.noUser'),
                  },
                  {
                    label: t('hr.fields.emergencyContact'),
                    value: e.emergencyContact && (
                      <span>
                        {e.emergencyContact.name} ·{' '}
                        <span className="ltr-content num">
                          {locale.phone(e.emergencyContact.phone)}
                        </span>
                      </span>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('hr.employees.sectionSalary')}</CardTitle>
            </CardHeader>
            <CardContent>
              {can('payroll.view') || can('employees.edit') ? (
                <InfoList
                  items={[
                    {
                      label: t('hr.salary.basic'),
                      value: <span className="num">{locale.currency(e.salary.basic)}</span>,
                    },
                    {
                      label: t('hr.salary.housing'),
                      value: <span className="num">{locale.currency(e.salary.housing)}</span>,
                    },
                    {
                      label: t('hr.salary.transport'),
                      value: <span className="num">{locale.currency(e.salary.transport)}</span>,
                    },
                    {
                      label: t('hr.salary.food'),
                      value: <span className="num">{locale.currency(e.salary.food)}</span>,
                    },
                    {
                      label: t('hr.salary.other'),
                      value: <span className="num">{locale.currency(e.salary.other)}</span>,
                    },
                    {
                      label: t('hr.fields.monthlyGross'),
                      value: (
                        <span className="num font-semibold">
                          {locale.currency(salaryTotal(e.salary))}
                        </span>
                      ),
                    },
                    {
                      label: t('hr.fields.iban'),
                      value: <span className="ltr-content num">{e.iban}</span>,
                    },
                    { label: t('hr.fields.bankName'), value: e.bankName },
                  ]}
                />
              ) : (
                <p className="text-sm text-muted-foreground">{t('hr.employees.salaryHidden')}</p>
              )}
            </CardContent>
          </Card>
          <div className="grid gap-4 sm:grid-cols-3 lg:col-span-2">
            <StatCard
              label={t('hr.attendance.presentDays')}
              value={o?.attendance?.presentDays ?? 0}
              loading={overview.isPending}
              footer={t('hr.common.thisMonth')}
            />
            <StatCard
              label={t('hr.attendance.lateMinutes')}
              value={duration(o?.attendance?.lateMinutes ?? 0)}
              loading={overview.isPending}
              footer={t('hr.common.thisMonth')}
            />
            <StatCard
              label={t('hr.leaves.annualRemaining')}
              value={o?.leaveBalances.find((b) => b.type === 'annual')?.remaining ?? '—'}
              loading={overview.isPending}
              footer={t('hr.common.days')}
            />
          </div>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">{t('hr.documents.title')}</CardTitle>
              <Can permission="employees.edit">
                <Button size="sm" onClick={() => setDoc('new')}>
                  <FilePlus2 />
                  {t('hr.documents.add')}
                </Button>
              </Can>
            </CardHeader>
            <CardContent>
              {docs.length === 0 ? (
                <EmptyState compact icon={IdCard} title={t('hr.documents.emptyTitle')} />
              ) : (
                <ul className="divide-y">
                  {docs.map((d) => {
                    const days = daysUntil(d.expiresAt)
                    return (
                      <li key={d.type} className="flex flex-wrap items-center gap-3 py-3">
                        <IdCard className="size-5 text-muted-foreground" aria-hidden />
                        <div className="min-w-40 flex-1">
                          <div className="font-medium">{t(`hr.documents.types.${d.type}`)}</div>
                          <div className="num ltr-content text-xs text-muted-foreground">
                            {d.number}
                          </div>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {d.expiresAt
                            ? t('hr.documents.expiresOn', { date: locale.date(d.expiresAt) })
                            : '—'}
                        </div>
                        {ALERT_DOCUMENTS.includes(d.type) || (days != null && days < 60) ? (
                          <ExpiryBadge days={days} />
                        ) : (
                          <Badge variant="muted">{t('hr.documents.valid')}</Badge>
                        )}
                        {d.fileName && (
                          <span className="text-xs text-muted-foreground">{d.fileName}</span>
                        )}
                        <Can permission="employees.edit">
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => setDoc(d)}>
                              {t('hr.documents.renew')}
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={t('common.delete')}
                              onClick={async () => {
                                const ok = await confirm({
                                  title: t('hr.documents.deleteTitle'),
                                  confirmLabel: t('common.delete'),
                                  destructive: true,
                                })
                                if (ok) removeDoc.mutate({ id: e.id, type: d.type })
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </Can>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">{t('hr.profile.recentAttendance')}</CardTitle>
              <Button variant="outline" size="sm" asChild>
                <Link to="/attendance" search={{ tab: 'calendar', employee: e.id }}>
                  {t('hr.attendance.openCalendar')}
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {overview.isPending ? (
                <BlockSkeleton />
              ) : !o?.recent.length ? (
                <EmptyState compact title={t('hr.attendance.emptyTitle')} />
              ) : (
                <ul className="divide-y text-sm">
                  {o.recent.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 py-2">
                      <span className="num w-28">{locale.date(r.date)}</span>
                      <Badge
                        variant={
                          r.status === 'present'
                            ? 'success'
                            : r.status === 'late'
                              ? 'warning'
                              : r.status === 'absent'
                                ? 'destructive'
                                : 'info'
                        }
                      >
                        {t(`hr.attendance.status.${r.status}`)}
                      </Badge>
                      <span className="num ltr-content text-muted-foreground">
                        {dubaiTime(r.actualIn) || '—'} → {dubaiTime(r.actualOut) || '—'}
                      </span>
                      {r.lateMinutes > 0 && (
                        <span className="text-warning">
                          {t('hr.attendance.lateBy', { time: duration(r.lateMinutes) })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            {(o?.leaveBalances ?? []).map((b) => (
              <StatCard
                key={b.type}
                label={t(`hr.leaves.types.${b.type}`)}
                value={b.remaining ?? '∞'}
                footer={t('hr.leaves.balanceFooter', { used: b.used, pending: b.pending })}
              />
            ))}
          </div>
          <Card>
            <CardContent className="pt-6">
              {!o?.leaves.length ? (
                <EmptyState compact title={t('hr.leaves.emptyTitle')} />
              ) : (
                <ul className="divide-y text-sm">
                  {o.leaves.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-3 py-2">
                      <span className="w-28">{t(`hr.leaves.types.${l.type}`)}</span>
                      <span className="num">
                        {locale.date(l.from)} → {locale.date(l.to)}
                      </span>
                      <span className="text-muted-foreground">
                        {t('hr.common.daysCount', { count: l.days })}
                      </span>
                      <Badge
                        variant={
                          l.status === 'approved'
                            ? 'success'
                            : l.status === 'pending'
                              ? 'warning'
                              : 'muted'
                        }
                      >
                        {t(`hr.leaves.status.${l.status}`)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payroll" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('hr.payroll.payslips')}</CardTitle>
            </CardHeader>
            <CardContent>
              {!o?.payslips.length ? (
                <EmptyState compact title={t('hr.payroll.noPayslips')} />
              ) : (
                <ul className="divide-y text-sm">
                  {o.payslips.map((p) => (
                    <li key={p.runId} className="flex items-center justify-between gap-3 py-2">
                      <Link
                        to="/payroll/runs/$runId"
                        params={{ runId: p.runId }}
                        className="font-medium text-primary hover:underline"
                      >
                        {p.period} · {p.number}
                      </Link>
                      <span className="num">{locale.currency(p.net)}</span>
                      <Badge variant={p.status === 'paid' ? 'success' : 'muted'}>
                        {t(`hr.payroll.status.${p.status}`)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('hr.advances.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              {!o?.advances.length ? (
                <EmptyState compact title={t('hr.advances.emptyTitle')} />
              ) : (
                <ul className="divide-y text-sm">
                  {o.advances.map((a) => (
                    <li
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>
                        {t(`hr.advances.types.${a.type}`)} ·{' '}
                        <span className="num">{locale.currency(a.amount)}</span>
                      </span>
                      <span className="num text-muted-foreground">
                        {t('hr.advances.progress', {
                          paid: a.paidInstalments,
                          total: a.instalments,
                        })}
                      </span>
                      <Badge variant={a.status === 'active' ? 'warning' : 'success'}>
                        {t(`hr.advances.status.${a.status}`)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <EmployeeFormDrawer open={editOpen} onOpenChange={setEditOpen} employee={e} />
      <DocumentDialog
        employeeId={e.id}
        document={doc === 'new' ? null : doc}
        open={doc !== null}
        onOpenChange={(open) => !open && setDoc(null)}
      />
    </>
  )
}
