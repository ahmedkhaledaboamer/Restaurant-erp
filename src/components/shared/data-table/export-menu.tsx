import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getErrorMessage } from '@/lib/errors'
import { formatNumber } from '@/lib/format'
import { type ExportColumn, exportCsv, exportExcel } from './export'

interface ExportMenuProps<T> {
  fileName: string
  total: number
  /** Rows of the current page (used when `fetchAll` is not provided) */
  pageRows: T[]
  /** Fetches every row matching the current filters/sort */
  fetchAll?: () => Promise<T[]>
  getColumns: () => ExportColumn<T>[]
  rtl?: boolean
}

export function ExportMenu<T>({
  fileName,
  total,
  pageRows,
  fetchAll,
  getColumns,
  rtl,
}: ExportMenuProps<T>) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)

  const run = async (format: 'csv' | 'xlsx') => {
    setBusy(true)
    const id = toast.loading(t('table.exporting'))
    try {
      const rows = fetchAll ? await fetchAll() : pageRows
      const columns = getColumns()
      const stamp = new Date().toISOString().slice(0, 10)
      const name = `${fileName}-${stamp}`
      if (format === 'csv') exportCsv(rows, columns, name)
      else await exportExcel(rows, columns, name, { rtl, sheetName: fileName })
      toast.success(t('table.exported', { count: rows.length }), { id })
    } catch (error) {
      toast.error(getErrorMessage(error), { id })
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={total === 0}>
        <Button variant="outline" size="sm" className="h-8" loading={busy}>
          {!busy && <Download />}
          <span className="hidden sm:inline">{t('table.export')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          {t('table.exportRows', {
            count: fetchAll ? total : pageRows.length,
            formatted: formatNumber(fetchAll ? total : pageRows.length),
          })}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void run('csv')}>
          <FileText />
          {t('table.exportCsv')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run('xlsx')}>
          <FileSpreadsheet />
          {t('table.exportExcel')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
