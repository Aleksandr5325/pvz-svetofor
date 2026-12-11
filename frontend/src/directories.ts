import { demoPvz } from './data/pvz.ts'

export type Region = { id: string; name: string; timezone: string }
export type Point = { id: string; region_id: string; name: string; address: string; is_active: boolean; closed_on?: string | null; coordinates?: [number, number] | null }
export type Rule = { day_of_week: number; open_time: string; close_time: string; is_day_off: boolean }
export type Capacity = { id: string; pvz_id: string; effective_from: string; ops_per_hour: number }

export type Directories = {
  regions: Region[]
  points: Point[]
  schedules: Record<string, Rule[]>
  capacity: Capacity[]
}

const storageKey = 'svetofor.directories.v1'

export function nextPointCode(points: Pick<Point, 'id'>[]): string {
  const used = new Set(points.map(point => point.id.toUpperCase()))
  for (let number = 1; ; number++) {
    const code = 'PVZ-' + String(number).padStart(3, '0')
    if (!used.has(code)) return code
  }
}

const regions = [...new Set(demoPvz.map(p => p.region))].map(name => ({
  id: name, name, timezone: 'Europe/Moscow'
}))
const points = demoPvz.map(p => ({
  id: p.id, name: p.name, address: p.address, region_id: p.region, is_active: p.isOpen
}))

function mergeById<T extends { id: string }>(base: T[], saved: T[]) {
  return [...new Map([...base, ...saved].map(item => [item.id, item])).values()]
}

export function loadDirectories(): Directories {
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(storageKey)
  const saved: Directories = raw ? JSON.parse(raw) : { regions: [], points: [], schedules: {}, capacity: [] }
  return { ...saved, regions: mergeById(regions, saved.regions), points: mergeById(points, saved.points) }
}

export function capacityAt(records: Capacity[], id: string, time: number) {
  let latest = -Infinity
  let value: number | undefined
  for (const row of records) {
    const start = Date.parse(row.effective_from)
    if (row.pvz_id === id && start <= time && start > latest) {
      latest = start
      value = row.ops_per_hour
    }
  }
  return value
}

export function saveDirectories(data: Directories) {
  localStorage.setItem(storageKey, JSON.stringify(data))
}

export const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

export function initialWeek(): Rule[] {
  return days.map((_, index) => ({
    day_of_week: index + 1, open_time: '10:00', close_time: '22:00', is_day_off: false
  }))
}
