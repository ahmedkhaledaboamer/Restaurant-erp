import { KeyRound, Pencil, Power, PowerOff, Trash2, UserRound } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import type { RowAction } from '@/components/shared/data-table'
import { useConfirm } from '@/components/shared/confirm-dialog'
import { useDeleteUser, useResetPin, useSetUserStatus } from '../api/use-users'
import type { User } from '../schemas/user.schema'
import { ResetPinDialog } from './reset-pin-dialog'

/**
 * Status / PIN / delete flows shared by the users table, quick view and details page.
 * Render `dialogs` once where the hook is used.
 */
export function useUserActions() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const currentUserId = useAppSelector((s) => s.auth.user?.id)
  const setStatus = useSetUserStatus()
  const deleteUser = useDeleteUser()
  const resetPin = useResetPin()
  const [pinResult, setPinResult] = useState<{ name: string; pin: string } | null>(null)

  const toggleStatus = useCallback(
    async (user: User) => {
      const next = user.status === 'active' ? 'inactive' : 'active'
      if (next === 'inactive') {
        const ok = await confirm({
          title: t('users.confirm.deactivateTitle', { name: user.name }),
          description: t('users.confirm.deactivateDescription'),
          confirmLabel: t('users.actions.deactivate'),
          destructive: true,
        })
        if (!ok) return
      }
      setStatus.mutate({ id: user.id, status: next, name: user.name })
    },
    [confirm, setStatus, t],
  )

  const remove = useCallback(
    async (user: User, onDeleted?: () => void) => {
      const ok = await confirm({
        title: t('users.confirm.deleteTitle', { name: user.name }),
        description: t('users.confirm.deleteDescription'),
        confirmLabel: t('common.delete'),
        destructive: true,
      })
      if (!ok) return
      onDeleted?.()
      deleteUser.mutate({ id: user.id, name: user.name })
    },
    [confirm, deleteUser, t],
  )

  const reset = useCallback(
    async (user: User) => {
      const ok = await confirm({
        title: t('users.confirm.resetPinTitle', { name: user.name }),
        description: t('users.confirm.resetPinDescription'),
        confirmLabel: t('users.actions.resetPin'),
      })
      if (!ok) return
      resetPin.mutate(
        { id: user.id },
        { onSuccess: ({ pin }) => setPinResult({ name: user.name, pin }) },
      )
    },
    [confirm, resetPin, t],
  )

  /** Row/menu actions for one user (permission-filtered by <RowActions>). */
  const actionsFor = useCallback(
    (
      user: User,
      handlers: { onView?: () => void; onEdit?: () => void; onDeleted?: () => void } = {},
    ): RowAction[] => {
      const isSelf = user.id === currentUserId
      return [
        {
          label: t('users.actions.view'),
          icon: UserRound,
          onSelect: () => handlers.onView?.(),
          hidden: !handlers.onView,
        },
        {
          label: t('common.edit'),
          icon: Pencil,
          onSelect: () => handlers.onEdit?.(),
          permission: 'users.edit',
          hidden: !handlers.onEdit,
        },
        {
          label:
            user.status === 'active' ? t('users.actions.deactivate') : t('users.actions.activate'),
          icon: user.status === 'active' ? PowerOff : Power,
          onSelect: () => void toggleStatus(user),
          permission: 'users.edit',
          disabled: isSelf,
          separator: true,
        },
        {
          label: t('users.actions.resetPin'),
          icon: KeyRound,
          onSelect: () => void reset(user),
          permission: 'users.resetPin',
        },
        {
          label: t('common.delete'),
          icon: Trash2,
          onSelect: () => void remove(user, handlers.onDeleted),
          permission: 'users.delete',
          destructive: true,
          disabled: isSelf,
          separator: true,
        },
      ]
    },
    [currentUserId, remove, reset, t, toggleStatus],
  )

  const dialogs = useMemo(
    () => <ResetPinDialog result={pinResult} onClose={() => setPinResult(null)} />,
    [pinResult],
  )

  return { actionsFor, toggleStatus, remove, resetPin: reset, dialogs, currentUserId }
}
