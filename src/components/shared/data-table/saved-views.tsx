import { Bookmark, BookmarkPlus, Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { TableQueryState } from './types'
import { type SavedView, type TablePrefs, useSavedViews } from './use-table-prefs'

interface SavedViewsMenuProps {
  tableId: string
  state: TableQueryState
  prefs: TablePrefs
  onApply: (view: SavedView) => void
}

const sameState = (a: TableQueryState, b: TableQueryState) =>
  JSON.stringify({ ...a, page: 1 }) === JSON.stringify({ ...b, page: 1 })

export function SavedViewsMenu({ tableId, state, prefs, onApply }: SavedViewsMenuProps) {
  const { t } = useTranslation()
  const { views, save, remove } = useSavedViews(tableId)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [name, setName] = useState('')
  const activeView = views.find((v) => sameState(v.state, state))

  const submit = () => {
    if (!name.trim()) return
    save({ name: name.trim(), state: { ...state, page: 1 }, ...prefs })
    toast.success(t('table.viewSaved', { name: name.trim() }))
    setName('')
    setDialogOpen(false)
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 max-w-[180px]">
            <Bookmark className={activeView ? 'fill-primary text-primary' : undefined} />
            <span className="hidden truncate sm:inline">
              {activeView?.name ?? t('table.views')}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>{t('table.savedViews')}</DropdownMenuLabel>
          {views.length === 0 && (
            <p className="px-2 pb-2 text-xs text-muted-foreground">{t('table.noSavedViews')}</p>
          )}
          {views.map((view) => (
            <DropdownMenuItem key={view.id} onSelect={() => onApply(view)} className="group">
              <Check className={activeView?.id === view.id ? 'text-primary' : 'invisible'} />
              <span className="flex-1 truncate">{view.name}</span>
              <button
                type="button"
                className="grid size-6 place-items-center rounded text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 group-focus:opacity-100"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  remove(view.id)
                }}
                aria-label={t('table.deleteView', { name: view.name })}
              >
                <Trash2 className="size-3.5" />
              </button>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setDialogOpen(true)}>
            <BookmarkPlus />
            {t('table.saveCurrentView')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('table.saveViewTitle')}</DialogTitle>
            <DialogDescription>{t('table.saveViewDescription')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="view-name">{t('table.viewName')}</Label>
              <Input
                id="view-name"
                autoFocus
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('table.viewNamePlaceholder')}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={!name.trim()}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
