export type Region = { id: string; name: string; timezone: string }
export type Point = { id: string; region_id: string; name: string; address: string; is_active: boolean }
export type Rule = { day_of_week: number; open_time: string; close_time: string; is_day_off: boolean }
export type Capacity = { id: string; pvz_id: string; effective_from: string; ops_per_hour: number }

export type Directories = {
  regions: Region[]
  points: Point[]
  schedules: Record<string, Rule[]>
  capacity: Capacity[]
}

const storageKey = 'svetofor.directories.v1'

export function loadDirectories(): Directories {
  const saved = localStorage.getItem(storageKey)
  if (saved) return JSON.parse(saved)
  return {
    regions: [{ id: 'REG-MSK', name: 'Москва и МО', timezone: 'Europe/Moscow' }],
    points: [{ id: 'PVZ-002', region_id: 'REG-MSK', name: 'Тверская', address: 'Москва, ул. Тверская, 12', is_active: true }],
    schedules: {},
    capacity: []
  }
}

export function saveDirectories(data: Directories) {
  localStorage.setItem(storageKey, JSON.stringify(data))
}

export const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

export function initialWeek(): Rule[] {
  return days.map((_, index) => ({
    day_of_week: index + 1, open_time: '09:00', close_time: '21:00', is_day_off: false
  }))
}
