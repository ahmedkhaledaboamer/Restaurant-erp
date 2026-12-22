import { Link, type ErrorComponentProps, useRouter } from '@tanstack/react-router'
import { Bug, Compass, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorState, IconIllustration } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { isApiError } from '@/services/api'

/** Thin progress bar while a route's loader/code chunk resolves. */
export function RoutePending() {
  return (
    <div className="fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden bg-primary/10">
      <div className="h-full w-full origin-left animate-indeterminate bg-primary" />
    </div>
  )
}

/** A code chunk that no longer exists on the server (the app was updated while open). */
const isStaleChunk = (error: unknown) =>
  error instanceof Error &&
  /dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(error.message)

/**
 * Error boundary of every route (router `defaultErrorComponent`): the failing screen is replaced,
 * the layout around it keeps working. Data errors show the server's message; crashes a friendly
 * page with retry / home (and the technical message in development).
 */
export function RouteErrorPage({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const { t } = useTranslation()
  const retry = () => {
    reset()
    void router.invalidate()
  }

  if (isApiError(error))
    return (
      <div className="grid min-h-[60vh] place-items-center p-6">
        <ErrorState error={error} onRetry={retry} />
      </div>
    )

  const stale = isStaleChunk(error)
  return (
    <div className="grid min-h-[60vh] place-items-center p-6" role="alert">
      <div className="flex max-w-md animate-fade-in-up flex-col items-center gap-5 text-center">
        <IconIllustration
          icon={stale ? RefreshCw : Bug}
          tone={stale ? undefined : 'destructive'}
          className="mb-4 size-28"
        />
        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-tight">
            {t(stale ? 'errors.updateTitle' : 'errors.crashTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(stale ? 'errors.updateDescription' : 'errors.crashDescription')}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {stale ? (
            <Button onClick={() => window.location.reload()}>
              <RefreshCw />
              {t('errors.reload')}
            </Button>
          ) : (
            <>
              <Button variant="outline" asChild>
                <Link to="/">{t('errors.goHome')}</Link>
              </Button>
              <Button onClick={retry}>
                <RefreshCw />
                {t('common.retry')}
              </Button>
            </>
          )}
        </div>
        {import.meta.env.DEV && error instanceof Error && (
          <details className="w-full rounded-lg border bg-muted/40 p-3 text-start text-xs">
            <summary className="cursor-pointer font-medium">{t('errors.technicalDetails')}</summary>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-muted-foreground">
              {error.message}
            </pre>
          </details>
        )}
      </div>
    </div>
  )
}

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-[70vh] place-items-center p-6">
      <div className="flex animate-fade-in-up flex-col items-center gap-5 text-center">
        <IconIllustration icon={Compass} className="mb-4 size-28" />
        <div className="space-y-2">
          <p className="text-sm font-semibold text-primary">404</p>
          <h1 className="text-2xl font-semibold tracking-tight">{t('errors.notFoundTitle')}</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            {t('errors.notFoundDescription')}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.history.back()}>
            {t('common.back')}
          </Button>
          <Button asChild>
            <Link to="/">{t('errors.goHome')}</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
