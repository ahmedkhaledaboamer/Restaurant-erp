import { Copy, Pencil, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '@/components/shared/confirm-dialog'
import type { RowAction } from '@/components/shared/data-table'
import { useLocale } from '@/hooks/use-locale'
import { useDeleteRole } from '../api/use-roles'
import type { Role } from '../schemas/role.schema'
import { RoleFormDialog } from './role-form-dialog'

/** Create / edit / duplicate / delete flows for roles. Render `dialogs` once. */
export function useRoleActions({
  onCreated,
  onDeleted,
}: { onCreated?: (role: Role) => void; onDeleted?: () => void } = {}) {
  const { t } = useTranslation()
  const { localized } = useLocale()
  const confirm = useConfirm()
  const deleteRole = useDeleteRole()
  const [form, setForm] = useState<{ open: boolean; role: Role | null; copyFrom: Role | null }>({
    open: false,
    role: null,
    copyFrom: null,
  })

  const openCreate = useCallback(
    (copyFrom: Role | null = null) => setForm({ open: true, role: null, copyFrom }),
    [],
  )
  const openEdit = useCallback((role: Role) => setForm({ open: true, role, copyFrom: null }), [])

  const remove = useCallback(
    async (role: Role) => {
      const ok = await confirm({
        title: t('roles.confirm.deleteTitle', { name: localized(role) }),
        description: t('roles.confirm.deleteDescription'),
        confirmLabel: t('common.delete'),
        destructive: true,
      })
      if (!ok) return
      onDeleted?.()
      deleteRole.mutate({ id: role.id, name: localized(role) })
    },
    [confirm, deleteRole, localized, onDeleted, t],
  )

  const actionsFor = useCallback(
    (role: Role): RowAction[] => [
      {
        label: t('roles.actions.editDetails'),
        icon: Pencil,
        onSelect: () => openEdit(role),
        permission: 'roles.edit',
      },
      {
        label: t('roles.actions.duplicate'),
        icon: Copy,
        onSelect: () => openCreate(role),
        permission: 'roles.create',
      },
      {
        label: t('common.delete'),
        icon: Trash2,
        onSelect: () => void remove(role),
        permission: 'roles.delete',
        destructive: true,
        separator: true,
        hidden: role.isSystem,
        disabled: role.usersCount > 0,
      },
    ],
    [openCreate, openEdit, remove, t],
  )

  const dialogs = useMemo(
    () => (
      <RoleFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        role={form.role}
        copyFrom={form.copyFrom}
        onCreated={onCreated}
      />
    ),
    [form, onCreated],
  )

  return { actionsFor, openCreate, openEdit, remove, dialogs }
}
