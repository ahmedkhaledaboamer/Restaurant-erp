export const TOUR_EVENT = 'apex:tour'

/** Starts the onboarding tour again (command palette, Preferences). */
export function restartTour() {
  window.dispatchEvent(new Event(TOUR_EVENT))
}
