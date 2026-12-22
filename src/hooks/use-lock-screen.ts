import { useLocation, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useAppDispatch } from '@/app/hooks'
import { screenLocked } from '@/features/auth/slice'

/** Locks the session and shows the lock screen, returning to the current page after unlock. */
export function useLockScreen() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const href = useLocation({ select: (l) => l.href })
  return useCallback(() => {
    dispatch(screenLocked())
    void navigate({ to: '/lock', search: { redirect: href } })
  }, [dispatch, navigate, href])
}
