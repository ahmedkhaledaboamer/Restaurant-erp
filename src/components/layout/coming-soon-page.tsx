import { Link } from '@tanstack/react-router'
import { ArrowLeft, Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/shared/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { MODULE_MAP, type ModuleKey } from '@/lib/modules'

/** Placeholder for modules delivered in later phases. */
export function ComingSoonPage({ module }: { module: ModuleKey }) {
  const { t } = useTranslation()
  const def = MODULE_MAP[module]
  const Icon = def.icon
  const highlights = t(`modules.${module}.highlights`, { returnObjects: true }) as string[]

  return (
    <>
      <PageHeader
        title={t(`nav.${module}`)}
        description={t(`modules.${module}.description`)}
        breadcrumbs={[{ label: t(`nav.groups.${def.group}`) }, { label: t(`nav.${module}`) }]}
      />
      <Card className="relative overflow-hidden">
        <div
          className="bg-grid absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]"
          aria-hidden
        />
        <div className="relative flex flex-col items-center gap-6 px-6 py-16 text-center sm:py-20">
          <div className="relative">
            <div
              className="absolute inset-0 animate-pulse rounded-3xl bg-primary/20 blur-2xl"
              aria-hidden
            />
            <div className="relative grid size-20 place-items-center rounded-3xl bg-brand-gradient text-white shadow-elevated">
              <Icon className="size-9" strokeWidth={1.75} />
            </div>
          </div>
          <div className="space-y-3">
            <Badge variant="brand" className="rounded-full px-3 py-1">
              {t('comingSoon.badge')}
            </Badge>
            <h2 className="text-2xl font-semibold tracking-tight">
              {t('comingSoon.title', { module: t(`nav.${module}`) })}
            </h2>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              {t('comingSoon.description')}
            </p>
          </div>
          {Array.isArray(highlights) && highlights.length > 0 && (
            <ul className="grid w-full max-w-lg gap-2 text-start sm:grid-cols-2">
              {highlights.map((h) => (
                <li
                  key={h}
                  className="flex items-center gap-2 rounded-lg border bg-card/80 px-3 py-2 text-sm"
                >
                  <span className="grid size-5 place-items-center rounded-full bg-primary/10 text-primary">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {h}
                </li>
              ))}
            </ul>
          )}
          <Button variant="outline" asChild>
            <Link to="/">
              <ArrowLeft className="rtl:-scale-x-100" />
              {t('comingSoon.back')}
            </Link>
          </Button>
        </div>
      </Card>
    </>
  )
}
