import { Plus, Printer as PrinterIcon, Trash2 } from 'lucide-react'
import { useFieldArray, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useLocale } from '@/hooks/use-locale'
import { useBranchOptions } from '../api/use-settings'
import {
  type KitchenConfig,
  kitchenConfigSchema,
  PAPER_WIDTHS,
  PRINTER_CONNECTIONS,
  PRINTER_KINDS,
} from '../schemas/system-config.schema'
import { ConfigSectionPage, useSectionForm } from './config-form'
import { SettingsSection } from './settings-section'

const NONE = 'none'
const ALL = 'all'

function KitchenForm({ value }: { value: KitchenConfig }) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const branches = useBranchOptions()
  const { form, disabled, onSubmit, bar } = useSectionForm('kitchen', kitchenConfigSchema, value)
  const printersArray = useFieldArray({ control: form.control, name: 'printers', keyName: '_key' })
  const printers = useWatch({ control: form.control, name: 'printers' }) ?? []
  const named = printers.filter((p) => p.name.trim())

  const addPrinter = () =>
    printersArray.append({
      id: `prn_${Date.now().toString(36)}`,
      name: '',
      kind: 'kitchen',
      connection: 'network',
      address: '',
      paperWidth: 80,
      branchId: null,
    })

  const removePrinter = (index: number) => {
    const id = printers[index]?.id
    printersArray.remove(index)
    // Stations and the receipt slot that used it fall back to "no printer"
    form.getValues('stations').forEach((s, i) => {
      if (s.printerId === id)
        form.setValue(`stations.${i}.printerId`, null, { shouldDirty: true, shouldValidate: true })
    })
    if (form.getValues('receiptPrinterId') === id)
      form.setValue('receiptPrinterId', null, { shouldDirty: true })
  }

  const printerSelect = (
    current: string | null,
    onChange: (id: string | null) => void,
    label: string,
  ) => (
    <Select
      value={current ?? NONE}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{t('settings.kitchen.noPrinter')}</SelectItem>
        {named.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {p.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-8 pb-20" noValidate>
        <SettingsSection
          id="settings-printers"
          title={t('settings.kitchen.printersTitle')}
          description={t('settings.kitchen.printersDescription')}
        >
          <div className="space-y-3">
            {printersArray.fields.map((printer, i) => (
              <fieldset
                key={printer._key}
                className="space-y-3 rounded-lg border p-3"
                aria-label={printers[i]?.name || t('settings.kitchen.newPrinter')}
              >
                <div className="flex items-center gap-2">
                  <PrinterIcon className="size-4 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {printers[i]?.name || t('settings.kitchen.newPrinter')}
                  </span>
                  <Badge variant="outline">
                    {t(`settings.kitchen.kinds.${printers[i]?.kind ?? 'kitchen'}`)}
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!printers[i]?.name}
                    onClick={() =>
                      toast.success(
                        t('settings.kitchen.testSent', { name: printers[i]?.name ?? '' }),
                      )
                    }
                  >
                    {t('settings.kitchen.testPrint')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 text-destructive hover:text-destructive"
                    disabled={disabled}
                    onClick={() => removePrinter(i)}
                    aria-label={t('settings.kitchen.removePrinter', {
                      name: printers[i]?.name ?? '',
                    })}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <FormField
                    control={form.control}
                    name={`printers.${i}.name`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>{t('settings.kitchen.name')}</FormLabel>
                        <FormControl>
                          <Input disabled={disabled} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`printers.${i}.kind`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('settings.kitchen.kind')}</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={disabled}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PRINTER_KINDS.map((k) => (
                              <SelectItem key={k} value={k}>
                                {t(`settings.kitchen.kinds.${k}`)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`printers.${i}.connection`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('settings.kitchen.connection')}</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={disabled}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PRINTER_CONNECTIONS.map((c) => (
                              <SelectItem key={c} value={c}>
                                {t(`settings.kitchen.connections.${c}`)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`printers.${i}.address`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('settings.kitchen.address')}</FormLabel>
                        <FormControl>
                          <Input
                            dir="ltr"
                            className="font-mono"
                            placeholder="192.168.1.60"
                            disabled={disabled}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`printers.${i}.paperWidth`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('settings.receipt.paperWidth')}</FormLabel>
                        <Select
                          value={String(field.value)}
                          onValueChange={(v) => field.onChange(Number(v))}
                          disabled={disabled}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PAPER_WIDTHS.map((w) => (
                              <SelectItem key={w} value={String(w)}>
                                {t('settings.receipt.mm', { width: w })}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`printers.${i}.branchId`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('settings.kitchen.branch')}</FormLabel>
                        <Select
                          value={field.value ?? ALL}
                          onValueChange={(v) => field.onChange(v === ALL ? null : v)}
                          disabled={disabled}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={ALL}>{t('settings.kitchen.allBranches')}</SelectItem>
                            {(branches.data ?? []).map((b) => (
                              <SelectItem key={b.id} value={b.id}>
                                {localized(b)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                </div>
              </fieldset>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || printersArray.fields.length >= 20}
            onClick={addPrinter}
          >
            <Plus />
            {t('settings.kitchen.addPrinter')}
          </Button>
          <FormField
            control={form.control}
            name="receiptPrinterId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('settings.kitchen.receiptPrinter')}</FormLabel>
                {printerSelect(field.value, field.onChange, t('settings.kitchen.receiptPrinter'))}
                <FormDescription>{t('settings.kitchen.receiptPrinterHint')}</FormDescription>
              </FormItem>
            )}
          />
        </SettingsSection>

        <SettingsSection
          id="settings-stations"
          title={t('settings.kitchen.stationsTitle')}
          description={t('settings.kitchen.stationsDescription')}
        >
          <div className="space-y-2">
            {value.stations.map((s, i) => (
              <div
                key={s.station}
                className="grid items-start gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,140px)_minmax(0,1fr)_96px_auto]"
              >
                <span className="pt-2 text-sm font-medium">{t(`ops.station.${s.station}`)}</span>
                <FormField
                  control={form.control}
                  name={`stations.${i}.printerId`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="sr-only">
                        {t('settings.kitchen.stationPrinter', {
                          station: t(`ops.station.${s.station}`),
                        })}
                      </FormLabel>
                      {printerSelect(
                        field.value,
                        field.onChange,
                        t('settings.kitchen.stationPrinter', {
                          station: t(`ops.station.${s.station}`),
                        }),
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`stations.${i}.copies`}
                  render={({ field }) => (
                    <FormItem>
                      <Select
                        value={String(field.value)}
                        onValueChange={(v) => field.onChange(Number(v))}
                        disabled={disabled}
                      >
                        <FormControl>
                          <SelectTrigger aria-label={t('settings.kitchen.copiesLabel')}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {[1, 2, 3].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {t('settings.kitchen.copies', { count: n })}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`stations.${i}.kds`}
                  render={({ field }) => (
                    <FormItem className="flex h-10 flex-row items-center gap-2 space-y-0">
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={(v) => {
                            field.onChange(v)
                            void form.trigger(`stations.${i}.printerId`)
                          }}
                          disabled={disabled}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">{t('settings.kitchen.kds')}</FormLabel>
                    </FormItem>
                  )}
                />
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t('settings.kitchen.stationsHint')}</p>
        </SettingsSection>
        {bar}
      </form>
    </Form>
  )
}

export function KitchenPrintersPage() {
  return (
    <ConfigSectionPage section="kitchen">
      {(value) => <KitchenForm value={value} />}
    </ConfigSectionPage>
  )
}
