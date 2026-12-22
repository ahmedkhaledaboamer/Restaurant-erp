import { closingTime, type DayHours, isOpenAt, nextOpening } from '@/lib/opening-hours'

export type RestaurantStatus =
  { open: true; closesAt: Date | null } | { open: false; opensAt: Date | null }

export function restaurantStatus(hours: DayHours[], now: Date): RestaurantStatus {
  return isOpenAt(hours, now)
    ? { open: true, closesAt: closingTime(hours, now) }
    : { open: false, opensAt: nextOpening(hours, now) }
}
