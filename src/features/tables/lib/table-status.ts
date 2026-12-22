import type { TableStatus } from '../schemas/table.schema'

/**
 * Floor colours: available green, occupied red, reserved amber, bill requested blue,
 * needs cleaning grey. Always paired with a label or icon, never colour alone.
 */
export const TABLE_STATUS_STYLE: Record<
  TableStatus,
  { surface: string; dot: string; text: string }
> = {
  available: {
    surface: 'border-success/70 bg-success/15',
    dot: 'bg-success',
    text: 'text-success',
  },
  occupied: {
    surface: 'border-destructive/70 bg-destructive/15',
    dot: 'bg-destructive',
    text: 'text-destructive',
  },
  reserved: {
    surface: 'border-warning/80 bg-warning/20',
    dot: 'bg-warning',
    text: 'text-warning',
  },
  billRequested: {
    surface: 'border-info/70 bg-info/15',
    dot: 'bg-info',
    text: 'text-info',
  },
  needsCleaning: {
    surface: 'border-muted-foreground/40 bg-muted',
    dot: 'bg-muted-foreground',
    text: 'text-muted-foreground',
  },
}

/** Minutes since the table was seated. */
export const minutesSince = (iso: string | null, now: number) =>
  iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000)) : 0
