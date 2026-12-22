import { useEffect, useId, useState } from 'react'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { dubaiTime } from '@/features/employees/components/people-shared'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { useEditAttendance } from '../api/use-attendance'
import {
  ATTENDANCE_STATUSES,
  type AttendanceRecord,
  type AttendanceStatus,
} from '../schemas/attendance.schema'

/** "HH:mm" on a Dubai date → ISO (handles a clock-out after midnight). */
const toIso = (date: string, hm: string, after?: string) => {
  if (!hm) return null
  let ms = Date.parse(`${date}T${hm}:00+04:00`)
  if (after && ms <= Date.parse(after)) ms += 86_400_000
  return new Date(ms).toISOString()
}

/** Manager correction of a day's attendance — the reason is kept in the audit log. */
export function AttendanceEditDialog({
  record,
  onClose,
}: {
  record: AttendanceRecord | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const can = usePermissions()
  const edit = useEditAttendance()
  const ids = { in: useId(), out: useId(), status: useId(), reason: useId() }
  const [inTime, setIn] = useState('')
  const [outTime, setOut] = useState('')
  const [status, setStatus] = useState<AttendanceStatus>('present')
  const [reason, setReason] = useState('')
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!record) return
    setIn(dubaiTime(record.actualIn))
    setOut(dubaiTime(record.actualOut))
    setStatus(record.status)
    setReason('')
    setError(false)
  }, [record])

  const readOnly = !can('attendance.edit')

  const submit = async () => {
    if (!record) return
    if (!reason.trim()) return setError(true)
    const actualIn = status === 'absent' || status === 'onLeave' ? null : toIso(record.date, inTime)
    const actualOut = actualIn ? toIso(record.date, outTime, actualIn) : null
    await edit.mutateAsync({
      id: record.id,
      payload: { actualIn, actualOut, status, reason: reason.trim() },
    })
    onClose()
  }

  return (
    <Dialog open={record !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('hr.attendance.editTitle')}</DialogTitle>
          <DialogDescription>
            {record && `${record.employeeName} · ${locale.date(record.date)}`}
            {record?.scheduledIn &&
              ` · ${t('hr.attendance.scheduled')} ${dubaiTime(record.scheduledIn)}–${dubaiTime(record.scheduledOut)}`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={ids.status}>{t('hr.fields.status')}</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as AttendanceStatus)}
              disabled={readOnly}
            >
              <SelectTrigger id={ids.status}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ATTENDANCE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`hr.attendance.status.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {status !== 'absent' && status !== 'onLeave' && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor={ids.in}>{t('hr.attendance.in')}</Label>
                <Input
                  id={ids.in}
                  type="time"
                  value={inTime}
                  onChange={(e) => setIn(e.target.value)}
                  disabled={readOnly}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={ids.out}>{t('hr.attendance.out')}</Label>
                <Input
                  id={ids.out}
                  type="time"
                  value={outTime}
                  onChange={(e) => setOut(e.target.value)}
                  disabled={readOnly}
                />
              </div>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor={ids.reason}>
              {t('hr.attendance.reason')}
              <span className="ms-0.5 text-destructive">*</span>
            </Label>
            <Textarea
              id={ids.reason}
              value={reason}
              aria-invalid={error || undefined}
              placeholder={t('hr.attendance.reasonPlaceholder')}
              onChange={(e) => {
                setReason(e.target.value)
                setError(false)
              }}
              disabled={readOnly}
            />
            {error && <p className="text-xs text-destructive">{t('validation.required')}</p>}
          </div>
          {record?.edited && (
            <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
              {t('hr.attendance.lastEdit', {
                by: record.edited.by,
                reason: record.edited.reason,
                at: locale.dateTime(record.edited.at),
              })}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {!readOnly && (
            <Button loading={edit.isPending} onClick={() => void submit()}>
              {t('common.save')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
