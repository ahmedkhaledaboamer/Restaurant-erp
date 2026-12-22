import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye } from 'lucide-react'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useBulkItems, usePricePreview } from '../api/use-menu-admin'
import { CHANNELS, priceUpdateSchema, type PriceUpdateValues } from '../schemas/menu-admin.schema'

/** Bulk price change by % or AED, with a before/after preview before anything is saved. */
export function BulkPriceDialog({
  ids,
  open,
  onOpenChange,
  onDone,
}: {
  ids: string[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const preview = usePricePreview()
  const bulk = useBulkItems()
  const form = useForm<PriceUpdateValues>({
    resolver: zodResolver(priceUpdateSchema),
    defaultValues: { mode: 'percent', value: 5, channels: [...CHANNELS], rounding: 'half' },
  })
  const values = useWatch({ control: form.control })

  // Any change invalidates the preview
  useEffect(() => preview.reset(), [JSON.stringify(values)]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) preview.reset()
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const runPreview = form.handleSubmit((v) => preview.mutate({ ids, update: v }))
  const apply = form.handleSubmit((v) =>
    bulk.mutate(
      { ids, action: { type: 'price', ...v } },
      {
        onSuccess: () => {
          onOpenChange(false)
          onDone()
        },
      },
    ),
  )

  const rows = preview.data ?? []
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('bo.menu.bulk.priceTitle', { count: ids.length })}</DialogTitle>
          <DialogDescription>{t('bo.menu.bulk.priceDescription')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => void runPreview(e)} className="space-y-4">
            <FormField
              control={form.control}
              name="mode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('bo.menu.bulk.mode')}</FormLabel>
                  <Segmented
                    value={field.value}
                    onChange={field.onChange}
                    className="flex w-full"
                    options={[
                      { value: 'percent', label: t('bo.menu.bulk.byPercent') },
                      { value: 'amount', label: t('bo.menu.bulk.byAmount') },
                    ]}
                  />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="value"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {values.mode === 'percent'
                        ? t('bo.menu.bulk.changePct')
                        : t('bo.menu.bulk.changeAed')}
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.5"
                        inputMode="decimal"
                        className="num"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rounding"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('bo.menu.bulk.rounding')}</FormLabel>
                    <Segmented
                      value={field.value}
                      onChange={field.onChange}
                      className="flex w-full"
                      options={(['none', 'half', 'whole'] as const).map((r) => ({
                        value: r,
                        label: t(`bo.menu.bulk.round.${r}`),
                      }))}
                    />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="channels"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('bo.menu.bulk.channels')}</FormLabel>
                  <div className="flex flex-wrap gap-4">
                    {CHANNELS.map((c) => (
                      <label key={c} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={field.value.includes(c)}
                          onCheckedChange={(on) =>
                            field.onChange(
                              on ? [...field.value, c] : field.value.filter((x) => x !== c),
                            )
                          }
                        />
                        {t(`bo.channels.${c}`)}
                      </label>
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            {preview.data && (
              <div className="max-h-64 overflow-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-start font-medium">
                        {t('bo.menu.fields.name')}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">
                        {t('bo.menu.bulk.channel')}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">{t('bo.menu.bulk.before')}</th>
                      <th className="px-3 py-2 text-end font-medium">{t('bo.menu.bulk.after')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.itemId}:${r.sizeId}:${r.channel}`} className="border-t">
                        <td className="px-3 py-1.5">
                          {f.pick(r.nameEn, r.nameAr)}
                          {r.sizeNameEn && (
                            <span className="text-muted-foreground">
                              {' · '}
                              {f.pick(r.sizeNameEn, r.sizeNameAr ?? '')}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-muted-foreground">
                          {t(`bo.channels.${r.channel}`)}
                        </td>
                        <td className="num px-3 py-1.5 text-end text-muted-foreground">
                          {f.money(r.before)}
                        </td>
                        <td
                          className={cn(
                            'num px-3 py-1.5 text-end font-medium',
                            r.after > r.before ? 'text-success' : 'text-destructive',
                          )}
                        >
                          <span className="inline-flex items-center gap-1">
                            <ArrowRight className="size-3 rtl:rotate-180" aria-hidden />
                            {f.money(r.after)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              {preview.data ? (
                <Button type="button" onClick={() => void apply()} loading={bulk.isPending}>
                  {t('bo.menu.bulk.apply', { count: rows.length })}
                </Button>
              ) : (
                <Button type="submit" loading={preview.isPending}>
                  <Eye />
                  {t('bo.menu.bulk.preview')}
                </Button>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
