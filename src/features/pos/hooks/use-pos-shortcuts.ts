import { useEffect, useRef } from 'react'
import type { PosOrderType } from '@/features/orders/schemas/order.schema'
import type { PosContextValue } from '../components/pos-context'
import { POS_TYPES } from '../components/order-setup-dialog'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))

const dialogOpen = () => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'))

/**
 * POS keyboard: F1 help · F2 or / search · F3 new · F4 send · F6 hold · F7 recall · F8 discount
 * · F9 pay · F10 bill · Alt+1…4 order type · +/− quantity · Delete remove the selected line.
 */
export function usePosShortcuts({
  ctx,
  setType,
}: {
  ctx: PosContextValue
  setType: (type: PosOrderType) => void
}) {
  const ref = useRef({ ctx, setType })
  ref.current = { ctx, setType }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { ctx, setType } = ref.current
      const { state, dispatch, openDialog, run, order } = ctx
      const fn = /^F\d+$/.test(e.key)
      if (dialogOpen()) {
        if (e.key === 'F1') e.preventDefault()
        return
      }
      if (!fn && isTyping(e.target) && e.key !== 'Escape') return
      const handled = () => e.preventDefault()

      if (e.altKey && /^[1-4]$/.test(e.key)) {
        const type = POS_TYPES[Number(e.key) - 1]
        if (type) setType(type)
        return handled()
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      switch (e.key) {
        case 'F1':
        case '?':
          openDialog({ kind: 'shortcuts' })
          return handled()
        case 'F2':
        case '/':
          ctx.searchRef.current?.focus()
          ctx.searchRef.current?.select()
          return handled()
        case 'F3':
          ctx.newOrder()
          return handled()
        case 'F4':
          void run('send')
          return handled()
        case 'F6':
          void run('hold')
          return handled()
        case 'F7':
          openDialog({ kind: 'recall' })
          return handled()
        case 'F8':
          if (order.items.length) openDialog({ kind: 'discount', target: 'order' })
          return handled()
        case 'F9':
          if (ctx.canPay) void run('pay')
          return handled()
        case 'F10':
          void run('bill')
          return handled()
        case 'Escape':
          if (isTyping(e.target)) (e.target as HTMLElement).blur()
          dispatch({ type: 'select', key: null })
          return
      }
      // Quantity / remove act on the selected unsaved line
      const line = state.lines.find((l) => l.key === state.selected) ?? state.lines.at(-1)
      if (!line) return
      if (e.key === '+' || e.key === '=') {
        dispatch({
          type: 'update',
          key: line.key,
          patch: { quantity: Math.min(99, line.quantity + 1) },
        })
        return handled()
      }
      if (e.key === '-') {
        if (line.quantity > 1)
          dispatch({ type: 'update', key: line.key, patch: { quantity: line.quantity - 1 } })
        return handled()
      }
      if (e.key === 'Delete') {
        dispatch({ type: 'remove', key: line.key })
        return handled()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
