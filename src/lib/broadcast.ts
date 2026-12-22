/**
 * Cross-tab nudges between screens open in the same browser (e.g. the storefront refreshes
 * its menu the moment the POS marks an item sold out).
 */
export type CrossTabMessage = { type: 'menuChanged' }

const channel =
  typeof window !== 'undefined' && 'BroadcastChannel' in window
    ? new BroadcastChannel('apex-aora')
    : null

export function broadcast(message: CrossTabMessage) {
  channel?.postMessage(message)
}

export function onBroadcast(handler: (message: CrossTabMessage) => void) {
  const listener = (event: MessageEvent<CrossTabMessage>) => handler(event.data)
  channel?.addEventListener('message', listener)
  return () => channel?.removeEventListener('message', listener)
}
