import { Link } from '@tanstack/react-router'
import { ArrowLeft, Clock4, LogIn, Mail, Search, Store, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setActiveBranch } from '@/app/ui-slice'
import { LanguageSwitcher, ThemeToggle } from '@/components/layout/preference-toggles'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { Logo } from '@/components/shared/logo'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useClock } from '@/features/attendance/api/use-attendance'
import { RoleBadge } from '@/features/roles/components/role-badge'
import { useBranchOptions } from '@/features/settings/api/use-settings'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { usePinLogin, useStaffList } from '../api/use-auth'
import type { StaffMember } from '../schemas/auth.schema'
import { LiveClock } from './live-clock'
import { PinPad } from './pin-pad'

const ALL = '__all'

/** Staff PIN login for shared POS/waiter tablets: pick your avatar → enter PIN. */
export function PinLoginPage({ redirect }: { redirect?: string }) {
  const { t } = useTranslation()
  const { localized, roleName } = useLocale()
  const dispatch = useAppDispatch()
  const branchId = useAppSelector((s) => s.ui.activeBranchId)
  const [selected, setSelected] = useState<StaffMember | null>(null)
  const [search, setSearch] = useState('')
  const [errorKey, setErrorKey] = useState(0)

  const branches = useBranchOptions()
  const staff = useStaffList(branchId)
  const login = usePinLogin(redirect)
  // Clock in/out with the same PIN, without signing in (Phase 5 attendance)
  const clock = useClock()
  const [mode, setMode] = useState<'login' | 'clock'>('login')

  const filtered = useMemo(
    () =>
      (staff.data ?? []).filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase())),
    [staff.data, search],
  )

  const onPin = (pin: string) => {
    if (!selected) return
    if (mode === 'clock') {
      clock.mutate(
        { userId: selected.id, pin },
        {
          onSuccess: (r) => {
            toast.success(
              t(r.action === 'in' ? 'hr.clock.clockedIn' : 'hr.clock.clockedOut', {
                name: r.employeeName,
                time: new Intl.DateTimeFormat('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Asia/Dubai',
                }).format(new Date(r.at)),
              }),
              r.action === 'in' && r.lateMinutes > 10
                ? { description: t('hr.clock.lateBy', { count: r.lateMinutes }) }
                : undefined,
            )
            setSelected(null)
            setMode('login')
          },
          onError: () => setErrorKey((k) => k + 1),
        },
      )
      return
    }
    login.mutate({ userId: selected.id, pin }, { onError: () => setErrorKey((k) => k + 1) })
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-background">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-primary/[0.07] to-transparent"
        aria-hidden
      />

      <header className="relative flex flex-wrap items-center gap-3 border-b bg-background/70 px-4 py-3 backdrop-blur sm:px-6">
        <Logo />
        <div className="ms-auto flex items-center gap-2">
          <Select
            value={branchId ?? ALL}
            onValueChange={(v) => {
              dispatch(setActiveBranch(v === ALL ? null : v))
              setSelected(null)
            }}
          >
            <SelectTrigger className="h-9 w-[200px]" aria-label={t('topbar.branch')}>
              <Store className="size-4 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('topbar.allBranches')}</SelectItem>
              {branches.data
                ?.filter((b) => b.status === 'active')
                .map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {localized(b)}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <LiveClock className="hidden px-2 text-end sm:block" />
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main className="relative flex flex-1 flex-col items-center px-4 py-8 sm:px-6 sm:py-12">
        {!selected ? (
          <div className="w-full max-w-5xl animate-fade-in-up space-y-8">
            <div className="flex flex-col items-center gap-2 text-center">
              <h1 className="text-3xl font-semibold tracking-tight">{t('auth.pin.whoTitle')}</h1>
              <p className="text-muted-foreground">{t('auth.pin.whoSubtitle')}</p>
            </div>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('auth.pin.searchStaff')}
              leading={<Search />}
              containerClassName="mx-auto max-w-sm"
              className="h-11 rounded-xl text-base"
              aria-label={t('auth.pin.searchStaff')}
            />
            {staff.isPending ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-5"
                  >
                    <Skeleton className="size-16 rounded-full" />
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                ))}
              </div>
            ) : staff.isError ? (
              <ErrorState
                error={staff.error}
                onRetry={() => void staff.refetch()}
                retrying={staff.isRefetching}
              />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Users}
                title={t('auth.pin.noStaffTitle')}
                description={t('auth.pin.noStaffDescription')}
              />
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {filtered.map((member) => (
                  <li key={member.id}>
                    <button
                      type="button"
                      onClick={() => {
                        login.reset()
                        setSelected(member)
                      }}
                      className="group flex w-full flex-col items-center gap-3 rounded-2xl border bg-card p-5 text-center shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-card focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 active:scale-[0.98]"
                    >
                      <UserAvatar
                        name={member.name}
                        src={member.avatarUrl}
                        size="xl"
                        className="transition-transform group-hover:scale-105"
                      />
                      <span className="w-full truncate text-sm font-semibold">{member.name}</span>
                      <RoleBadge color={member.roleColor} name={roleName(member)} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="flex w-full max-w-sm animate-fade-in-up flex-col items-center gap-6">
            <Button
              variant="ghost"
              className="self-start"
              onClick={() => {
                setSelected(null)
                setMode('login')
              }}
            >
              <ArrowLeft className="rtl:-scale-x-100" />
              {t('auth.pin.switchUser')}
            </Button>
            <div className="flex flex-col items-center gap-3 text-center">
              <UserAvatar
                name={selected.name}
                src={selected.avatarUrl}
                size="2xl"
                className="rounded-full ring-4 ring-primary/15"
              />
              <div>
                <p className="text-xl font-semibold">{selected.name}</p>
                <p className="text-sm text-muted-foreground">
                  {mode === 'clock' ? t('hr.clock.enterPin') : t('auth.pin.enterPin')}
                </p>
              </div>
            </div>
            <div
              role="radiogroup"
              aria-label={t('hr.clock.mode')}
              className="grid w-full grid-cols-2 gap-1 rounded-xl border bg-muted/50 p-1"
            >
              {(['login', 'clock'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => {
                    setMode(m)
                    login.reset()
                    clock.reset()
                  }}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    mode === m
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {m === 'login' ? <LogIn className="size-4" /> : <Clock4 className="size-4" />}
                  {m === 'login' ? t('hr.clock.signIn') : t('hr.clock.clockInOut')}
                </button>
              ))}
            </div>
            <PinPad
              length={selected.pinLength}
              onComplete={onPin}
              loading={mode === 'clock' ? clock.isPending : login.isPending}
              errorKey={errorKey}
              error={
                mode === 'clock'
                  ? clock.isError
                    ? getErrorMessage(clock.error)
                    : null
                  : login.isError
                    ? getErrorMessage(login.error)
                    : null
              }
            />
          </div>
        )}
      </main>

      <footer className="relative flex justify-center pb-6">
        <Button variant="link" asChild className="text-muted-foreground">
          <Link to="/login" search={{ redirect }}>
            <Mail />
            {t('auth.pin.useEmail')}
          </Link>
        </Button>
      </footer>
    </div>
  )
}
