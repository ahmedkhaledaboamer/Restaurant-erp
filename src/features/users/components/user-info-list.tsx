import {
  CalendarPlus,
  Globe2,
  KeyRound,
  LogIn,
  Mail,
  MapPin,
  Phone,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { useLocale } from '@/hooks/use-locale'
import { LANGUAGES } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { UserLookups } from '../api/use-user-lookups'
import type { User } from '../schemas/user.schema'

export function InfoRow({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    // A <dl> group may hold only <dt>/<dd>, so the icon lives inside the <dt>
    <div className={cn('relative min-w-0 py-3 ps-11', className)}>
      <dt className="text-xs text-muted-foreground">
        <span
          className="absolute start-0 top-3 grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground"
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-medium">{children}</dd>
    </div>
  )
}

/** Contact + account facts about a user, as a definition list. */
export function UserInfoList({
  user,
  lookups,
  sections = ['contact', 'access', 'account'],
}: {
  user: User
  lookups: UserLookups
  sections?: ('contact' | 'access' | 'account')[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const language = LANGUAGES.find((l) => l.code === user.language)

  return (
    <dl className="divide-y">
      {sections.includes('contact') && (
        <>
          <InfoRow icon={Mail} label={t('users.fields.email')}>
            <a
              href={`mailto:${user.email}`}
              className="ltr-content break-all hover:text-primary hover:underline"
            >
              {user.email}
            </a>
          </InfoRow>
          <InfoRow icon={Phone} label={t('users.fields.phone')}>
            <a
              href={`tel:${user.phone}`}
              className="ltr-content num hover:text-primary hover:underline"
            >
              {locale.phone(user.phone)}
            </a>
          </InfoRow>
        </>
      )}
      {sections.includes('access') && (
        <InfoRow icon={MapPin} label={t('users.fields.branches')}>
          <span className="flex flex-wrap gap-1.5">
            {user.branchIds.map((id) => {
              const branch = lookups.branchById.get(id)
              return (
                <Badge key={id} variant="outline" className="font-normal">
                  {branch ? locale.localized(branch) : id}
                </Badge>
              )
            })}
          </span>
        </InfoRow>
      )}
      {sections.includes('account') && (
        <>
          <InfoRow icon={Globe2} label={t('users.fields.language')}>
            <span lang={user.language}>{language?.label ?? user.language}</span>
          </InfoRow>
          <InfoRow icon={KeyRound} label={t('users.fields.pin')}>
            {user.hasPin ? (
              <span className="text-success">{t('users.pinSet')}</span>
            ) : (
              <span className="text-warning">{t('users.pinNotSet')}</span>
            )}
          </InfoRow>
          <InfoRow icon={LogIn} label={t('users.fields.lastLogin')}>
            {user.lastLoginAt ? (
              <>
                {locale.relative(user.lastLoginAt)}
                <span className="num ms-1.5 text-xs font-normal text-muted-foreground">
                  {locale.dateTime(user.lastLoginAt)}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">{t('users.neverLoggedIn')}</span>
            )}
          </InfoRow>
          <InfoRow icon={CalendarPlus} label={t('users.fields.createdAt')}>
            <span className="num">{locale.date(user.createdAt)}</span>
          </InfoRow>
        </>
      )}
    </dl>
  )
}
