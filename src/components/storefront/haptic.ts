/**
 * A short vibration on phones that support it. Browsers block vibration until the
 * person has interacted with the page, so skip it before then instead of logging an error.
 */
export function haptic(pattern: number | number[]) {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  navigator.vibrate(pattern)
}
