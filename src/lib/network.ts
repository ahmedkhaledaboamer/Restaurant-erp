/**
 * Connection status for the staff app: the browser's online flag, plus a "simulate offline"
 * switch (POS menu) to demo the offline queue without unplugging anything.
 */
import { storage } from './storage'

const KEY = 'network.simulateOffline'
let simulated = storage.get<boolean>(KEY, false, 'session')
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

if (typeof window !== 'undefined') {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
}

export const network = {
  isOnline: () => !simulated && (typeof navigator === 'undefined' || navigator.onLine !== false),
  isSimulatedOffline: () => simulated,
  setSimulatedOffline(value: boolean) {
    simulated = value
    storage.set(KEY, value, 'session')
    notify()
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
