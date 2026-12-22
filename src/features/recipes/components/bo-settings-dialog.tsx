import { zodResolver } from '@hookform/resolvers/zod'
import { Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Can } from '@/components/shared/can'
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
  type BackOfficeSettings,
  backOfficeSettingsSchema,
} from '@/features/inventory/schemas/inventory.schema'
import { useBoSettings, useUpdateBoSettings } from '../api/use-recipes'

const FIELDS = [
  ['costThresholdPct', '%'],
  ['targetCostPct', '%'],
  ['poApprovalThreshold', 'AED'],
  ['priceIncreaseAlertPct', '%'],
  ['expiryWarningDays', 'days'],
] as const

/** Thresholds shared by costing, purchasing approvals and stock alerts (manager only, audited). */
export function BoSettingsButton() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Can permission={['inventory.approve', 'purchasing.approve', 'menu.approve']} mode="any">
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Settings2 />
        {t('bo.settings.title')}
      </Button>
      <BoSettingsDialog open={open} onOpenChange={setOpen} />
    </Can>
  )
}

function BoSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { t } = useTranslation()
  const settings = useBoSettings()
  const update = useUpdateBoSettings()
  const form = useForm<BackOfficeSettings>({ resolver: zodResolver(backOfficeSettingsSchema) })

  useEffect(() => {
    if (open && settings.data) {
      const { vatPercent: _v, pricesIncludeVat: _p, ...values } = settings.data
      form.reset(values)
    }
  }, [open, settings.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = form.handleSubmit((values) =>
    update.mutate(values, { onSuccess: () => onOpenChange(false) }),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('bo.settings.title')}</DialogTitle>
          <DialogDescription>{t('bo.settings.description')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
            {FIELDS.map(([name, unit]) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t(`bo.settings.fields.${name}`)}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        className="num max-w-40"
                        trailing={
                          <span className="pe-2 text-xs">{t(`bo.settings.units.${unit}`)}</span>
                        }
                        {...field}
                        value={field.value ?? ''}
                      />
                    </FormControl>
                    <FormDescription>{t(`bo.settings.hints.${name}`)}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={update.isPending}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
