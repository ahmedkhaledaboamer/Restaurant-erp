/** Seeded floor plans: areas per branch and table positions on the 1000 × 640 canvas. */
import type { Branch } from '@/features/settings/schemas/settings.schema'
import type { TableShape } from '@/features/tables/schemas/table.schema'
import type { AreaRecord } from '../ops/types'

export interface TableLayout {
  areaId: string
  shape: TableShape
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

const AREAS = [
  { key: 'indoor', nameEn: 'Indoor', nameAr: 'الصالة الداخلية', share: 0.5 },
  { key: 'terrace', nameEn: 'Terrace', nameAr: 'التراس', share: 0.31 },
  { key: 'vip', nameEn: 'VIP', nameAr: 'كبار الشخصيات', share: 0.19 },
] as const

const SIZE: Record<TableShape, [number, number]> = {
  round: [90, 90],
  square: [90, 90],
  rect: [150, 90],
}

/** Shape from the seat count: 2 → round, 4 → square, 6+ → rectangle. */
export const shapeForSeats = (seats: number): TableShape =>
  seats <= 2 ? 'round' : seats <= 4 ? 'square' : 'rect'

export function createFloor(branch: Branch, seats: number[]) {
  const code = branch.code.toLowerCase().replace(/-/g, '')
  const areas: AreaRecord[] = AREAS.map((a) => ({
    id: `area_${code}_${a.key}`,
    branchId: branch.id,
    nameEn: a.nameEn,
    nameAr: a.nameAr,
  }))

  const total = seats.length
  const counts = AREAS.map((a) => Math.round(total * a.share))
  counts[0] = total - counts[1]! - counts[2]!

  const layouts: TableLayout[] = []
  let index = 0
  AREAS.forEach((_, areaIndex) => {
    const count = counts[areaIndex]!
    const columns = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(count * 1.6))))
    for (let k = 0; k < count; k++, index++) {
      const shape = shapeForSeats(seats[index] ?? 4)
      const [width, height] = SIZE[shape]
      const col = k % columns
      const row = Math.floor(k / columns)
      const cellW = 1000 / columns
      layouts.push({
        areaId: areas[areaIndex]!.id,
        shape,
        x: Math.round(col * cellW + (cellW - width) / 2),
        y: Math.min(640 - height, 40 + row * 150),
        width,
        height,
        rotation: 0,
      })
    }
  })
  return { areas, layouts }
}
