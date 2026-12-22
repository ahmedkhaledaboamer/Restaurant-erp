import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Info,
  RotateCcw,
  Upload,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { usePermission, usePermissions } from '@/hooks/use-permission'
import { useLocale } from '@/hooks/use-locale'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { useImportData } from '../api/use-system-config'
import { applyMapping, autoMap, downloadText, parseCsv, toCsv } from '../lib/csv'
import { DATA_DEFS, type DataEntityDef, validateRows } from '../lib/data-entities'
import { DATA_ENTITIES, type DataEntity, type ImportResult } from '../schemas/system-config.schema'
import { SettingsSection } from './settings-section'

const MAX_BYTES = 2 * 1024 * 1024
const PREVIEW_ROWS = 25
const SKIP = '__skip'

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date())

function ExportSection() {
  const { t } = useTranslation()
  const can = usePermissions()
  const [busy, setBusy] = useState<DataEntity | null>(null)

  const exportCsv = async (def: DataEntityDef) => {
    setBusy(def.entity)
    try {
      const rows = await def.fetchAll()
      const headers = rows[0] ? Object.keys(rows[0]) : def.fields.map((f) => f.key)
      downloadText(
        `apex-${def.entity}-${today()}.csv`,
        toCsv([headers, ...rows.map((r) => headers.map((h) => r[h]))]),
      )
      toast.success(t('settings.data.exported', { count: rows.length }))
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <SettingsSection
      id="settings-export"
      title={t('settings.data.exportTitle')}
      description={t('settings.data.exportDescription')}
    >
      <ul className="divide-y rounded-lg border">
        {DATA_ENTITIES.map((entity) => {
          const def = DATA_DEFS[entity]
          const allowed = can(def.exportPermission, 'any')
          return (
            <li key={entity} className="flex items-center gap-3 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
                <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{t(`settings.data.entities.${entity}`)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {allowed ? t(`settings.data.entityHints.${entity}`) : t('settings.data.noAccess')}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={!allowed || busy !== null}
                loading={busy === entity}
                onClick={() => void exportCsv(def)}
              >
                <Download />
                {t('settings.data.exportCsv')}
              </Button>
            </li>
          )
        })}
      </ul>
    </SettingsSection>
  )
}

interface ParsedFile {
  name: string
  headers: string[]
  rows: string[][]
}

function ImportSection() {
  const { t } = useTranslation()
  const { number } = useLocale()
  const canImport = usePermission('settings.edit')
  const importData = useImportData()
  const fileInput = useRef<HTMLInputElement>(null)
  const [entity, setEntity] = useState<DataEntity>('menuItems')
  const [file, setFile] = useState<ParsedFile | null>(null)
  const [mapping, setMapping] = useState<Record<string, number | null>>({})
  const [onlyProblems, setOnlyProblems] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const def = DATA_DEFS[entity]

  const checks = useMemo(
    () => (file ? validateRows(def, applyMapping(file.rows, mapping)) : []),
    [file, def, mapping],
  )
  const valid = checks.filter((c) => Object.keys(c.errors).length === 0)
  const invalidCount = checks.length - valid.length
  const missingRequired = def.fields.filter((f) => f.required && mapping[f.key] == null)
  const shown = checks
    .map((check, index) => ({ ...check, line: index + 2 }))
    .filter((c) => !onlyProblems || Object.keys(c.errors).length > 0)
    .slice(0, PREVIEW_ROWS)

  const reset = () => {
    setFile(null)
    setResult(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  const chooseEntity = (next: DataEntity) => {
    setEntity(next)
    setResult(null)
  }

  // Columns are matched again whenever the file or the data set changes
  useEffect(() => {
    setMapping(file ? autoMap(file.headers, DATA_DEFS[entity].fields) : {})
  }, [file, entity])

  const onFile = async (f: File | undefined) => {
    if (!f) return
    setResult(null)
    if (f.size > MAX_BYTES) {
      toast.error(t('settings.data.tooBig'))
      return
    }
    const parsed = parseCsv(await f.text())
    if (parsed.length < 2) {
      toast.error(t('settings.data.emptyFile'))
      return
    }
    const [headers, ...rows] = parsed as [string[], ...string[][]]
    setFile({ name: f.name, headers, rows })
  }

  const downloadTemplate = () =>
    downloadText(`apex-${entity}-template.csv`, toCsv([def.fields.map((f) => f.key)]))

  const runImport = () =>
    importData.mutate(
      { entity, rows: valid.map((c) => c.row), keyField: def.keyField },
      {
        onSuccess: (r) => {
          setResult(r)
          toast.success(t('settings.data.imported', { count: r.received }))
        },
      },
    )

  return (
    <SettingsSection
      id="settings-import"
      title={t('settings.data.importTitle')}
      description={t('settings.data.importDescription')}
    >
      <div className="space-y-2">
        <Label>{t('settings.data.dataSet')}</Label>
        <RadioGroup
          value={entity}
          onValueChange={(v) => chooseEntity(v as DataEntity)}
          className="grid-cols-2 sm:grid-cols-4"
          aria-label={t('settings.data.dataSet')}
        >
          {DATA_ENTITIES.map((e) => (
            <RadioCard key={e} value={e} className="items-center py-2.5 text-center text-sm">
              {t(`settings.data.entities.${e}`)}
            </RadioCard>
          ))}
        </RadioGroup>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          id="data-import-file"
          aria-label={t('settings.data.chooseFile')}
          tabIndex={-1}
          onChange={(e) => void onFile(e.target.files?.[0])}
          disabled={!canImport}
        />
        <Button
          type="button"
          disabled={!canImport}
          onClick={() => fileInput.current?.click()}
          aria-controls="data-import-file"
        >
          <FileUp />
          {file ? t('settings.data.chooseAnother') : t('settings.data.chooseFile')}
        </Button>
        <Button type="button" variant="ghost" onClick={downloadTemplate}>
          <Download />
          {t('settings.data.template')}
        </Button>
        {file && (
          <Button type="button" variant="ghost" onClick={reset}>
            <RotateCcw />
            {t('settings.data.clear')}
          </Button>
        )}
      </div>
      {!canImport && (
        <p className="text-sm text-muted-foreground">{t('settings.data.importNoAccess')}</p>
      )}

      {file && (
        <>
          <div className="space-y-3">
            <p className="text-sm font-medium">
              {t('settings.data.mappingTitle', { file: file.name })}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {def.fields.map((field) => {
                const id = `map-${field.key}`
                return (
                  <div key={field.key} className="space-y-1.5">
                    <Label htmlFor={id} className="flex items-center gap-1">
                      {t(`settings.data.fields.${field.key}`)}
                      {field.required && <span className="text-destructive">*</span>}
                      {field.key === def.keyField && (
                        <Badge variant="muted" className="ms-1">
                          {t('settings.data.matchKey')}
                        </Badge>
                      )}
                    </Label>
                    <Select
                      value={mapping[field.key] == null ? SKIP : String(mapping[field.key])}
                      onValueChange={(v) =>
                        setMapping((m) => ({ ...m, [field.key]: v === SKIP ? null : Number(v) }))
                      }
                    >
                      <SelectTrigger id={id}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SKIP}>{t('settings.data.skipColumn')}</SelectItem>
                        {file.headers.map((h, i) => (
                          <SelectItem key={`${h}-${i}`} value={String(i)}>
                            {h || t('settings.data.columnN', { n: i + 1 })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="muted">{t('settings.data.rows', { count: checks.length })}</Badge>
              <Badge variant="success">{t('settings.data.valid', { count: valid.length })}</Badge>
              {invalidCount > 0 && (
                <Badge variant="destructive">
                  {t('settings.data.invalid', { count: invalidCount })}
                </Badge>
              )}
              <label className="ms-auto flex items-center gap-2 text-sm">
                <Switch checked={onlyProblems} onCheckedChange={setOnlyProblems} />
                {t('settings.data.onlyProblems')}
              </label>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14">{t('settings.data.line')}</TableHead>
                    {def.fields.map((f) => (
                      <TableHead key={f.key} className="whitespace-nowrap">
                        {t(`settings.data.fields.${f.key}`)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={def.fields.length + 1} className="text-center text-sm">
                        {t('settings.data.noProblems')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    shown.map(({ row, errors, line }) => (
                      <TableRow key={line}>
                        <TableCell className="num text-muted-foreground">
                          <span className="flex items-center gap-1">
                            {Object.keys(errors).length ? (
                              <AlertCircle
                                className="size-3.5 text-destructive"
                                aria-label={t('settings.data.hasErrors')}
                              />
                            ) : (
                              <CheckCircle2
                                className="size-3.5 text-success"
                                aria-label={t('settings.data.ok')}
                              />
                            )}
                            {number(line)}
                          </span>
                        </TableCell>
                        {def.fields.map((f) => (
                          <TableCell
                            key={f.key}
                            className={cn(
                              'max-w-48 truncate text-sm',
                              errors[f.key] && 'bg-destructive/5 text-destructive',
                            )}
                          >
                            <span className="block truncate">{row[f.key] || '—'}</span>
                            {errors[f.key] && (
                              <span className="block text-xs">{t(errors[f.key]!)}</span>
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            {checks.length > PREVIEW_ROWS && (
              <p className="text-xs text-muted-foreground">
                {t('settings.data.previewLimit', { count: PREVIEW_ROWS })}
              </p>
            )}
          </div>

          {missingRequired.length > 0 && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {t('settings.data.mapRequired', {
                fields: missingRequired.map((f) => t(`settings.data.fields.${f.key}`)).join(', '),
              })}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Info className="size-3.5" aria-hidden />
              {t('settings.data.simulatedNote')}
            </p>
            <Button
              type="button"
              disabled={!canImport || valid.length === 0 || missingRequired.length > 0}
              loading={importData.isPending}
              onClick={runImport}
            >
              <Upload />
              {t('settings.data.importRows', { count: valid.length })}
            </Button>
          </div>

          {result && (
            <div
              className="rounded-lg border border-success/30 bg-success/5 p-4 text-sm"
              role="status"
            >
              <p className="mb-2 flex items-center gap-2 font-medium">
                <CheckCircle2 className="size-4 text-success" aria-hidden />
                {t('settings.data.resultTitle')}
              </p>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(['received', 'created', 'updated', 'skipped'] as const).map((k) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground">
                      {t(`settings.data.result.${k}`)}
                    </dt>
                    <dd className="num text-lg font-semibold">{number(result[k])}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </>
      )}
    </SettingsSection>
  )
}

/** Settings → Data tools: CSV export and a checked, mapped CSV import (simulated by the mock). */
export function DataToolsPage() {
  return (
    <div className="space-y-8">
      <ExportSection />
      <ImportSection />
    </div>
  )
}
