import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Permission } from '@/lib/modules'
import { storage } from '@/lib/storage'
import type { AuthSession, LoginMethod, SessionUser } from './schemas/auth.schema'

export interface AuthState {
  token: string | null
  user: SessionUser | null
  permissions: Permission[]
  method: LoginMethod | null
  /** Persist across browser restarts (localStorage) vs. tab only (sessionStorage) */
  remember: boolean
  locked: boolean
}

export const SESSION_STORAGE_KEY = 'session'

const empty: AuthState = {
  token: null,
  user: null,
  permissions: [],
  method: null,
  remember: false,
  locked: false,
}

function loadInitial(): AuthState {
  const persisted =
    storage.get<AuthState | null>(SESSION_STORAGE_KEY, null, 'local') ??
    storage.get<AuthState | null>(SESSION_STORAGE_KEY, null, 'session')
  return persisted?.token ? { ...empty, ...persisted } : empty
}

const authSlice = createSlice({
  name: 'auth',
  initialState: loadInitial,
  reducers: {
    sessionStarted(
      _state,
      action: PayloadAction<AuthSession & { method: LoginMethod; remember: boolean }>,
    ) {
      const { token, user, permissions, method, remember } = action.payload
      return { token, user, permissions, method, remember, locked: false }
    },
    sessionRefreshed(
      state,
      action: PayloadAction<{ user: SessionUser; permissions: Permission[] }>,
    ) {
      state.user = action.payload.user
      state.permissions = action.payload.permissions
    },
    screenLocked(state) {
      if (state.token) state.locked = true
    },
    screenUnlocked(state) {
      state.locked = false
    },
    loggedOut() {
      return empty
    },
  },
})

export const { sessionStarted, sessionRefreshed, screenLocked, screenUnlocked, loggedOut } =
  authSlice.actions

export default authSlice.reducer
