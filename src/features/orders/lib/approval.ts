/**
 * Manager approvals: sensitive actions (void, refund, big discount, cash out, cancelling a sent
 * order, closing a shift with a cash difference) ask for a manager PIN. The server issues a
 * single-use approval id (valid 2 minutes) that the action then sends along.
 */
import { useSyncExternalStore } from 'react'
import { isApiError } from '@/services/api'
import type { ApprovalAction } from '../schemas/ops.schema'

export interface ApprovalPrompt {
  id: number
  action: ApprovalAction
  /** Extra context shown in the dialog (e.g. the cash difference) */
  details?: Record<string, unknown>
  resolve: (approvalId: string | null) => void
}

let prompt: ApprovalPrompt | null = null
let seq = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/** Opens the manager-PIN dialog; resolves with the approval id, or null if dismissed. */
export function requestApproval(
  action: ApprovalAction,
  details?: Record<string, unknown>,
): Promise<string | null> {
  prompt?.resolve(null)
  return new Promise((resolve) => {
    prompt = {
      id: ++seq,
      action,
      details,
      resolve: (id) => {
        prompt = null
        notify()
        resolve(id)
      },
    }
    notify()
  })
}

export function useApprovalPrompt() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => prompt,
  )
}

export class ApprovalCancelledError extends Error {
  constructor() {
    super('Approval cancelled')
    this.name = 'ApprovalCancelledError'
  }
}

export const isApprovalCancelled = (e: unknown) => e instanceof ApprovalCancelledError

/**
 * Runs an action that may need a manager. `always` asks for the PIN up front (void, refund);
 * otherwise the action is tried first and the PIN is asked only if the server requires it.
 */
export async function withApproval<T>(
  action: ApprovalAction,
  run: (approvalId: string | null) => Promise<T>,
  { always = false }: { always?: boolean } = {},
): Promise<T> {
  if (always) {
    const id = await requestApproval(action)
    if (!id) throw new ApprovalCancelledError()
    return run(id)
  }
  try {
    return await run(null)
  } catch (error) {
    if (!isApiError(error) || error.code !== 'APPROVAL_REQUIRED') throw error
    const needed = (error.details?.action as ApprovalAction | undefined) ?? action
    const id = await requestApproval(needed, error.details)
    if (!id) throw new ApprovalCancelledError()
    return run(id)
  }
}
