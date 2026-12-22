import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useUsers } from '@/features/users/api/use-users'
import { useLocale } from '@/hooks/use-locale'
import { usePermissions } from '@/hooks/use-permission'
import { isApiError } from '@/services/api'
import { useCreateEmployee, useUpdateEmployee } from '../api/use-employees'
import {
  DEPARTMENTS,
  type Department,
  EMPLOYEE_STATUSES,
  type EmployeeFormValues,
  employeeFormSchema,
  type EmployeePayload,
  type EmployeeRow,
  JOB_TITLES,
  NATIONALITIES,
} from '../schemas/employee.schema'
import { SectionTitle, SelectField, TextField } from './form-fields'
import { useBranchNames } from './people-shared'

const NONE = '__none__'

const toValues = (e: EmployeeRow | null): EmployeeFormValues =>
  e
    ? {
        name: e.name,
        jobTitle: e.jobTitle,
        department: e.department,
        branchId: e.branchId,
        phone: e.phone.replace(/^\+971/, ''),
        email: e.email ?? '',
        nationality: e.nationality,
        gender: e.gender,
        birthDate: e.birthDate ?? '',
        hireDate: e.hireDate,
        status: e.status,
        salary: { ...e.salary },
        iban: e.iban,
        bankName: e.bankName,
        userId: e.userId,
        annualLeaveDays: e.annualLeaveDays,
      }
    : {
        name: '',
        jobTitle: 'waiter',
        department: 'service',
        branchId: '',
        phone: '',
        email: '',
        nationality: 'IN',
        gender: 'male',
        birthDate: '',
        hireDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date()),
        status: 'active',
        salary: { basic: 0, housing: 0, transport: 0, food: 0, other: 0 },
        iban: '',
        bankName: '',
        userId: null,
        annualLeaveDays: 30,
      }

export function EmployeeFormDrawer({
  open,
  onOpenChange,
  employee,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: EmployeeRow | null
}) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const confirm = useConfirm()
  const can = usePermissions()
  const { branches } = useBranchNames()
  const users = useUsers(
    { page: 1, pageSize: 500, sort: [{ id: 'name', desc: false }] },
    { enabled: open && can('users.view') },
  )
  const create = useCreateEmployee()
  const update = useUpdateEmployee()
  const form = useForm<EmployeeFormValues, unknown, EmployeePayload>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues: toValues(employee),
  })

  useEffect(() => {
    if (open) form.reset(toValues(employee))
  }, [open, employee, form])

  const department = form.watch('department') as Department
  const userId = form.watch('userId')

  const requestClose = async () => {
    if (form.formState.isDirty) {
      const ok = await confirm({
        title: t('common.discardTitle'),
        description: t('common.discardDescription'),
        confirmLabel: t('common.discard'),
        destructive: true,
      })
      if (!ok) return
    }
    onOpenChange(false)
  }

  const onSubmit = form.handleSubmit(async (payload) => {
    try {
      if (employee) await update.mutateAsync({ id: employee.id, payload })
      else await create.mutateAsync(payload)
      onOpenChange(false)
    } catch (error) {
      if (isApiError(error) && error.fieldErrors)
        for (const [field, message] of Object.entries(error.fieldErrors))
          form.setError(field as keyof EmployeeFormValues, { message })
    }
  })

  const money = (
    name: `salary.${'basic' | 'housing' | 'transport' | 'food' | 'other'}`,
    label: string,
  ) => (
    <TextField
      control={form.control}
      name={name}
      label={label}
      type="number"
      inputMode="decimal"
      step="50"
    />
  )

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : void requestClose())}>
      <SheetContent className="sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {employee ? t('hr.employees.editTitle') : t('hr.employees.createTitle')}
          </SheetTitle>
          <SheetDescription>{t('hr.employees.formDescription')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(e) => void onSubmit(e)}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody className="space-y-6">
              <section className="space-y-4">
                <SectionTitle>{t('hr.employees.sectionProfile')}</SectionTitle>
                <TextField
                  control={form.control}
                  name="name"
                  label={t('hr.fields.name')}
                  required
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    control={form.control}
                    name="phone"
                    label={t('hr.fields.phone')}
                    prefix="+971"
                    inputMode="tel"
                    dir="ltr"
                    required
                  />
                  <TextField
                    control={form.control}
                    name="email"
                    label={t('hr.fields.email')}
                    type="email"
                    dir="ltr"
                  />
                  <SelectField
                    control={form.control}
                    name="nationality"
                    label={t('hr.fields.nationality')}
                    options={NATIONALITIES.map((n) => ({
                      value: n,
                      label: t(`hr.nationalities.${n}`),
                    }))}
                    required
                  />
                  <SelectField
                    control={form.control}
                    name="gender"
                    label={t('hr.fields.gender')}
                    options={['male', 'female'].map((g) => ({
                      value: g,
                      label: t(`hr.gender.${g}`),
                    }))}
                  />
                  <TextField
                    control={form.control}
                    name="birthDate"
                    label={t('hr.fields.birthDate')}
                    type="date"
                  />
                  <TextField
                    control={form.control}
                    name="hireDate"
                    label={t('hr.fields.hireDate')}
                    type="date"
                    required
                  />
                </div>
              </section>

              <section className="space-y-4">
                <SectionTitle>{t('hr.employees.sectionJob')}</SectionTitle>
                <div className="grid gap-4 sm:grid-cols-2">
                  <SelectField
                    control={form.control}
                    name="department"
                    label={t('hr.fields.department')}
                    options={DEPARTMENTS.map((d) => ({
                      value: d,
                      label: t(`hr.departments.${d}`),
                    }))}
                    onValueChange={(d) =>
                      form.setValue('jobTitle', JOB_TITLES[d as Department][0], {
                        shouldDirty: true,
                      })
                    }
                    required
                  />
                  <SelectField
                    control={form.control}
                    name="jobTitle"
                    label={t('hr.fields.jobTitle')}
                    options={JOB_TITLES[department].map((j) => ({
                      value: j,
                      label: t(`hr.jobTitles.${j}`),
                    }))}
                    required
                  />
                  <SelectField
                    control={form.control}
                    name="branchId"
                    label={t('hr.common.branch')}
                    options={branches.map((b) => ({ value: b.id, label: localized(b) }))}
                    placeholder={t('hr.common.chooseBranch')}
                    required
                  />
                  <SelectField
                    control={form.control}
                    name="status"
                    label={t('hr.fields.status')}
                    options={EMPLOYEE_STATUSES.map((s) => ({
                      value: s,
                      label: t(`hr.employees.status.${s}`),
                    }))}
                  />
                  <TextField
                    control={form.control}
                    name="annualLeaveDays"
                    label={t('hr.fields.annualLeaveDays')}
                    type="number"
                    inputMode="numeric"
                  />
                  {can('users.view') && (
                    <div className="space-y-2">
                      <SelectField
                        control={form.control}
                        name="userId"
                        label={t('hr.fields.systemUser')}
                        options={[
                          { value: NONE, label: t('hr.employees.noUser') },
                          ...(users.data?.data ?? []).map((u) => ({ value: u.id, label: u.name })),
                        ]}
                        onValueChange={(v) =>
                          v === NONE && form.setValue('userId', null, { shouldDirty: true })
                        }
                      />
                      {!userId && (
                        <p className="text-xs text-muted-foreground">
                          {t('hr.employees.noUserHint')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-4">
                <SectionTitle>{t('hr.employees.sectionSalary')}</SectionTitle>
                <div className="grid gap-4 sm:grid-cols-3">
                  {money('salary.basic', t('hr.salary.basic'))}
                  {money('salary.housing', t('hr.salary.housing'))}
                  {money('salary.transport', t('hr.salary.transport'))}
                  {money('salary.food', t('hr.salary.food'))}
                  {money('salary.other', t('hr.salary.other'))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    control={form.control}
                    name="iban"
                    label={t('hr.fields.iban')}
                    placeholder="AE07 0331 2345 6789 0123 456"
                    dir="ltr"
                    description={t('hr.employees.ibanHint')}
                  />
                  <TextField
                    control={form.control}
                    name="bankName"
                    label={t('hr.fields.bankName')}
                  />
                </div>
              </section>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => void requestClose()}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={create.isPending || update.isPending}>
                {employee ? t('common.saveChanges') : t('hr.employees.create')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
