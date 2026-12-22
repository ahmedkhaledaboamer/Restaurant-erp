import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { preferredLanguage, type LanguageCode } from '@/lib/i18n'
import { storage } from '@/lib/storage'

export type ThemePreference = 'light' | 'dark' | 'system'
export type TableDensity = 'compact' | 'normal'

export interface UiState {
  theme: ThemePreference
  language: LanguageCode
  sidebarCollapsed: boolean
  /** `null` = all branches (owner/manager) */
  activeBranchId: string | null
  /** 0 disables auto-lock */
  autoLockMinutes: number
  tableDensity: TableDensity
}

export const UI_STORAGE_KEY = 'ui'

const defaults: UiState = {
  theme: 'system',
  language: 'en',
  sidebarCollapsed: false,
  activeBranchId: null,
  autoLockMinutes: 10,
  tableDensity: 'normal',
}

function loadInitial(): UiState {
  const saved = storage.get<Partial<UiState>>(UI_STORAGE_KEY, {})
  return { ...defaults, ...saved, language: preferredLanguage() }
}

const uiSlice = createSlice({
  name: 'ui',
  initialState: loadInitial,
  reducers: {
    setTheme(state, action: PayloadAction<ThemePreference>) {
      state.theme = action.payload
    },
    setLanguage(state, action: PayloadAction<LanguageCode>) {
      state.language = action.payload
    },
    toggleSidebar(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed
    },
    setSidebarCollapsed(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload
    },
    setActiveBranch(state, action: PayloadAction<string | null>) {
      state.activeBranchId = action.payload
    },
    setAutoLockMinutes(state, action: PayloadAction<number>) {
      state.autoLockMinutes = action.payload
    },
    setTableDensity(state, action: PayloadAction<TableDensity>) {
      state.tableDensity = action.payload
    },
  },
})

export const {
  setTheme,
  setLanguage,
  toggleSidebar,
  setSidebarCollapsed,
  setActiveBranch,
  setAutoLockMinutes,
  setTableDensity,
} = uiSlice.actions

export default uiSlice.reducer
