import type { LucideIcon } from 'lucide-react'
import { MoreHorizontal } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { usePermissions } from '@/hooks/use-permission'
import type { Permission } from '@/lib/modules'

export interface RowAction {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  permission?: Permission
  destructive?: boolean
  disabled?: boolean
  /** Draw a separator above this item */
  separator?: boolean
  hidden?: boolean
}

/** "⋯" menu for a table row. Items the user lacks permission for are hidden. */
export function RowActions({ actions, label }: { actions: RowAction[]; label?: string }) {
  const { t } = useTranslation()
  const can = usePermissions()
  const visible = actions.filter((a) => !a.hidden && (!a.permission || can(a.permission)))
  if (visible.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
          aria-label={label ?? t('table.rowActions')}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
        {visible.map((action, i) => (
          <Fragment key={action.label}>
            {action.separator && i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuItem
              destructive={action.destructive}
              disabled={action.disabled}
              onSelect={action.onSelect}
            >
              {action.icon && <action.icon />}
              {action.label}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
