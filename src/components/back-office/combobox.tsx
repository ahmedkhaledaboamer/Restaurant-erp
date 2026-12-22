import { Check, ChevronsUpDown } from 'lucide-react'
import { forwardRef, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface ComboOption {
  value: string
  label: string
  /** Secondary text (SKU, unit, cost…) — also searchable */
  hint?: string
  group?: string
  keywords?: string[]
  disabled?: boolean
  icon?: ReactNode
}

interface ComboboxProps {
  value: string | null | undefined
  onChange: (value: string) => void
  options: ComboOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  className?: string
  id?: string
  'aria-invalid'?: boolean
  'aria-label'?: string
  /** Called after a choice is made (e.g. to move focus to the quantity field) */
  onSelected?: () => void
}

/** Searchable select for long lists (ingredients, suppliers, items). Keyboard: type, ↑/↓, Enter. */
export const Combobox = forwardRef<HTMLButtonElement, ComboboxProps>(function Combobox(
  {
    value,
    onChange,
    options,
    placeholder,
    searchPlaceholder,
    emptyText,
    disabled,
    className,
    onSelected,
    ...aria
  },
  ref,
) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  const groups = [...new Set(options.map((o) => o.group ?? ''))]

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'w-full justify-between px-3 font-normal aria-[invalid=true]:border-destructive',
            !selected && 'text-muted-foreground',
            className,
          )}
          {...aria}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {selected?.icon}
            <span className="truncate">
              {selected?.label ?? placeholder ?? t('bo.common.select')}
            </span>
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder={searchPlaceholder ?? t('bo.common.search')} />
          <CommandList>
            <CommandEmpty>{emptyText ?? t('bo.common.noMatches')}</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup key={group || 'all'} heading={group || undefined}>
                {options
                  .filter((o) => (o.group ?? '') === group)
                  .map((o) => (
                    <CommandItem
                      key={o.value}
                      value={`${o.label} ${o.hint ?? ''} ${(o.keywords ?? []).join(' ')} ${o.value}`}
                      disabled={o.disabled}
                      onSelect={() => {
                        onChange(o.value)
                        setOpen(false)
                        onSelected?.()
                      }}
                    >
                      <Check
                        className={cn(
                          'size-4 shrink-0',
                          o.value === value ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      {o.icon}
                      <span className="min-w-0 flex-1 truncate">{o.label}</span>
                      {o.hint && (
                        <span className="num shrink-0 text-xs text-muted-foreground">{o.hint}</span>
                      )}
                    </CommandItem>
                  ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
})
