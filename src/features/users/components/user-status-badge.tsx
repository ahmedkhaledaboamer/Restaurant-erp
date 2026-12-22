import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import type { UserStatus } from '../schemas/user.schema'

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { t } = useTranslation()
  return (
    <Badge variant={status === 'active' ? 'success' : 'muted'} dot>
      {t(`users.status.${status}`)}
    </Badge>
  )
}
