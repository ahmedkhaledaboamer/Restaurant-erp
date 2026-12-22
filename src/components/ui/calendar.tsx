import { ChevronLeft, ChevronRight } from 'lucide-react'
import * as React from 'react'
import { DayPicker } from 'react-day-picker'
import { useTranslation } from 'react-i18next'
import { buttonVariants } from '@/components/ui/button'
import { getDateLocale } from '@/lib/format'
import { cn } from '@/lib/utils'

export type CalendarProps = React.ComponentProps<typeof DayPicker>

/** react-day-picker v9, styled with design tokens. Locale + direction follow the app language. */
function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  const { i18n } = useTranslation()
  const lang = i18n.language === 'ar' ? 'ar' : 'en'

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      locale={getDateLocale(lang)}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      weekStartsOn={1}
      className={cn('p-3', className)}
      classNames={{
        months: 'relative flex flex-col gap-4 sm:flex-row',
        month: 'flex w-full flex-col gap-3',
        month_caption: 'flex h-8 items-center justify-center',
        caption_label: 'text-sm font-semibold',
        nav: 'absolute inset-x-0 top-0 z-10 flex items-center justify-between',
        button_previous: cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }), 'size-8'),
        button_next: cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }), 'size-8'),
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: 'w-9 text-[11px] font-medium uppercase text-muted-foreground',
        week: 'mt-1 flex w-full',
        day: 'relative size-9 p-0 text-center text-sm [&:has([aria-selected].range-middle)]:bg-primary/10 first:[&:has(.range-middle)]:rounded-s-md last:[&:has(.range-middle)]:rounded-e-md',
        day_button: cn(
          buttonVariants({ variant: 'ghost' }),
          'size-9 rounded-md p-0 font-normal aria-selected:opacity-100',
        ),
        range_start:
          'range-start rounded-s-md bg-primary/10 [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary',
        range_end:
          'range-end rounded-e-md bg-primary/10 [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary',
        range_middle:
          'range-middle bg-primary/10 [&>button]:rounded-none [&>button]:bg-transparent [&>button]:text-foreground',
        selected:
          '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground',
        today: '[&>button]:font-semibold [&>button]:text-primary',
        outside: 'text-muted-foreground/50 [&>button]:text-muted-foreground/50',
        disabled: 'text-muted-foreground opacity-50',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          // Nav renders fixed left/right chevrons; mirror them in RTL so "previous" points right.
          orientation === 'left' ? (
            <ChevronLeft className="size-4 rtl:-scale-x-100" />
          ) : (
            <ChevronRight className="size-4 rtl:-scale-x-100" />
          ),
      }}
      {...props}
    />
  )
}

export { Calendar }
