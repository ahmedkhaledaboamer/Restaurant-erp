import { createContext, type Dispatch, useContext } from 'react'
import type { OpsMenu, OrderListRow } from '@/features/orders/schemas/ops.schema'
import type { PosActions } from '../api/use-pos-actions'
import type { PosAction, PosState } from '../lib/pos-state'

export type PosDialog =
  | { kind: 'modifier'; itemId: string; lineKey?: string }
  | { kind: 'line'; key: string }
  | { kind: 'setup' }
  | { kind: 'discount'; target: 'order' | { lineKey: string } | { itemId: string } }
  | { kind: 'recall' }
  | { kind: 'cancel' }
  | { kind: 'pay'; orderId: string }
  | { kind: 'shortcuts' }
  | { kind: 'tile'; itemId: string }

export interface PosContextValue {
  state: PosState
  dispatch: Dispatch<PosAction>
  menu: OpsMenu
  /** The saved order the ticket is attached to */
  saved: OrderListRow | null
  /** Saved order + unsaved lines, with totals */
  order: OrderListRow
  actions: PosActions
  canPay: boolean
  pending: boolean
  dialog: PosDialog | null
  openDialog: (dialog: PosDialog | null) => void
  /** Validates the order setup (table, customer…); opens the setup dialog when incomplete */
  ensureReady: () => boolean
  /** Saves (if needed) and runs: Send, Hold, Pay, Print bill */
  run: (action: 'send' | 'hold' | 'pay' | 'bill') => Promise<void>
  newOrder: () => void
  /** Attaches the ticket to a saved order (recall, a seated table…) */
  openOrder: (orderId: string) => void
  searchRef: React.RefObject<HTMLInputElement | null>
}

export const PosContext = createContext<PosContextValue | null>(null)

export function usePos() {
  const ctx = useContext(PosContext)
  if (!ctx) throw new Error('usePos must be used inside the POS')
  return ctx
}
