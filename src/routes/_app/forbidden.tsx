import { createFileRoute, Link } from '@tanstack/react-router'
import { ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/_app/forbidden')({
  component: function ForbiddenPage() {
    const { t } = useTranslation()
    return (
      <EmptyState
        className="min-h-[60vh]"
        icon={ShieldAlert}
        title={t('errors.forbiddenTitle')}
        description={t('errors.forbiddenDescription')}
        action={
          <Button asChild>
            <Link to="/">{t('errors.goHome')}</Link>
          </Button>
        }
      />
    )
  },
})
