import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { setLanguage } from '@/app/ui-slice'
import { getHomePath, safeRedirect } from '@/lib/route-guards'
import { authApi } from '@/services/api'
import type { AuthSession, LoginMethod } from '../schemas/auth.schema'
import { loggedOut, screenUnlocked, sessionRefreshed, sessionStarted } from '../slice'

export const authKeys = {
  me: ['auth', 'me'] as const,
  staff: (branchId?: string | null) => ['auth', 'staff', branchId ?? 'all'] as const,
}

/** Stores the session, applies the user's language and navigates to the target page. */
function useCompleteLogin() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return (session: AuthSession, method: LoginMethod, remember: boolean, redirect?: string) => {
    queryClient.clear()
    dispatch(sessionStarted({ ...session, method, remember }))
    dispatch(setLanguage(session.user.language))
    void navigate({ to: safeRedirect(redirect) ?? getHomePath(session.permissions), replace: true })
  }
}

export function useLogin(redirect?: string) {
  const complete = useCompleteLogin()
  return useMutation({
    mutationFn: (v: { email: string; password: string; remember: boolean }) =>
      authApi.login({ email: v.email, password: v.password }),
    onSuccess: (session, v) => complete(session, 'password', v.remember, redirect),
  })
}

export function usePinLogin(redirect?: string) {
  const complete = useCompleteLogin()
  return useMutation({
    mutationFn: authApi.pinLogin,
    onSuccess: (session) => complete(session, 'pin', false, redirect),
  })
}

export function useStaffList(branchId?: string | null) {
  return useQuery({
    queryKey: authKeys.staff(branchId),
    queryFn: () => authApi.staff(branchId),
    staleTime: 60_000,
  })
}

export function useUnlock(redirect?: string) {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const permissions = useAppSelector((s) => s.auth.permissions)
  return useMutation({
    mutationFn: authApi.verifyPin,
    onSuccess: () => {
      dispatch(screenUnlocked())
      void navigate({ to: safeRedirect(redirect) ?? getHomePath(permissions), replace: true })
    },
  })
}

export function useLogout() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => authApi.logout().catch(() => undefined),
    onSettled: () => {
      dispatch(loggedOut())
      queryClient.clear()
      void navigate({ to: '/login', replace: true })
    },
  })
}

/** Refreshes the current user + permissions from the API (e.g. after a role change). */
export function useSessionSync() {
  const dispatch = useAppDispatch()
  const token = useAppSelector((s) => s.auth.token)
  const query = useQuery({
    queryKey: authKeys.me,
    queryFn: authApi.me,
    enabled: Boolean(token),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  })
  useEffect(() => {
    if (query.data) dispatch(sessionRefreshed(query.data))
  }, [query.data, dispatch])
  return query
}
