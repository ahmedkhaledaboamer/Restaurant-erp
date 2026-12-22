import { Languages, Monitor, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setLanguage, setTheme, type ThemePreference } from '@/app/ui-slice'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useResolvedTheme } from '@/hooks/use-theme'
import { LANGUAGES, type LanguageCode } from '@/lib/i18n'

export function LanguageSwitcher() {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const language = useAppSelector((s) => s.ui.language)
  const next: LanguageCode = language === 'ar' ? 'en' : 'ar'
  const nextLabel = LANGUAGES.find((l) => l.code === next)!.label
  return (
    <SimpleTooltip label={t('topbar.switchLanguage', { language: nextLabel })}>
      <Button
        variant="ghost"
        size="sm"
        className="h-9 gap-1.5 px-2.5 font-semibold"
        onClick={() => dispatch(setLanguage(next))}
      >
        <Languages className="text-muted-foreground" />
        {/* Visible code first, then the full label: the accessible name contains what is shown */}
        <span className="text-xs" lang={next}>
          {next === 'ar' ? 'ع' : 'EN'}
        </span>
        <span className="sr-only">{t('topbar.switchLanguage', { language: nextLabel })}</span>
      </Button>
    </SimpleTooltip>
  )
}

export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const theme = useAppSelector((s) => s.ui.theme)
  const resolved = useResolvedTheme()
  const Icon = resolved === 'dark' ? Moon : Sun
  return (
    <DropdownMenu>
      <SimpleTooltip label={t('topbar.theme')}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className={className} aria-label={t('topbar.theme')}>
            <Icon className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(v) => dispatch(setTheme(v as ThemePreference))}
        >
          <DropdownMenuRadioItem value="light">
            <Sun />
            {t('theme.light')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon />
            {t('theme.dark')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor />
            {t('theme.system')}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
