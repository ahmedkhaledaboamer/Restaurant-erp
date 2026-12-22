import { zodResolver } from '@hookform/resolvers/zod'
import { Paperclip } from 'lucide-react'
import { useEffect, useId } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'
import { Label } from '@/components/ui/label'
import { useSaveDocument } from '../api/use-employees'
import {
  DOCUMENT_TYPES,
  documentFormSchema,
  type DocumentPayload,
  type EmployeeDocument,
} from '../schemas/employee.schema'
import { SelectField, TextField } from './form-fields'

const empty: DocumentPayload = {
  type: 'visa',
  number: '',
  issuedAt: '',
  expiresAt: '',
  fileName: null,
  previewUrl: null,
}

/** Add or renew an employee document (the upload is kept as a file name in the mock). */
export function DocumentDialog({
  employeeId,
  document,
  open,
  onOpenChange,
}: {
  employeeId: string
  document: EmployeeDocument | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const fileId = useId()
  const save = useSaveDocument()
  const form = useForm<DocumentPayload>({
    resolver: zodResolver(documentFormSchema),
    defaultValues: empty,
  })
  useEffect(() => {
    if (open)
      form.reset(
        document
          ? {
              type: document.type,
              number: document.number,
              issuedAt: document.issuedAt ?? '',
              expiresAt: document.expiresAt ?? '',
              fileName: document.fileName,
              previewUrl: null,
            }
          : empty,
      )
  }, [open, document, form])
  const fileName = form.watch('fileName')

  const onSubmit = form.handleSubmit(async (payload) => {
    await save.mutateAsync({ id: employeeId, payload })
    onOpenChange(false)
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {document ? t('hr.documents.renewTitle') : t('hr.documents.addTitle')}
          </DialogTitle>
          <DialogDescription>{t('hr.documents.dialogDescription')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <SelectField
              control={form.control}
              name="type"
              label={t('hr.documents.type')}
              options={DOCUMENT_TYPES.map((d) => ({
                value: d,
                label: t(`hr.documents.types.${d}`),
              }))}
            />
            <TextField
              control={form.control}
              name="number"
              label={t('hr.documents.number')}
              dir="ltr"
              required
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField
                control={form.control}
                name="issuedAt"
                label={t('hr.documents.issuedAt')}
                type="date"
              />
              <TextField
                control={form.control}
                name="expiresAt"
                label={t('hr.documents.expiresAt')}
                type="date"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={fileId}>{t('hr.documents.file')}</Label>
              <label
                htmlFor={fileId}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground hover:bg-accent"
              >
                <Paperclip className="size-4" aria-hidden />
                <span className="truncate">{fileName ?? t('hr.documents.chooseFile')}</span>
              </label>
              <input
                id={fileId}
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) form.setValue('fileName', file.name, { shouldDirty: true })
                }}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
