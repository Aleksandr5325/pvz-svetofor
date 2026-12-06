import type { Capacity, Directories, Point, Region, Rule } from './directories'

export async function request<T>(token: string, path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Authorization: 'Bearer ' + token }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch('/api/v1' + path, {
    method, headers, body: JSON.stringify(body), redirect: 'error'
  })
  if (response.status === 401) throw new Error('Токен недействителен. Подключитесь с действующим токеном.')
  if (response.status === 403) throw new Error('Сервер отклонил запрос: недостаточно прав.')
  if (!response.ok) throw new Error('Ошибка API: HTTP ' + response.status)
  return response.json()
}

export async function readDirectories(token: string): Promise<Directories> {
  const [regions, points] = await Promise.all([
    request<Region[]>(token, '/regions'), request<Point[]>(token, '/pvz')
  ])
  const details = await Promise.all(points.map(async point => {
    const path = '/pvz/' + encodeURIComponent(point.id)
    const [schedule, capacity] = await Promise.all([
      request<{ rules: Rule[] }>(token, path + '/schedule'),
      request<Capacity[]>(token, path + '/capacity')
    ])
    return { id: point.id, rules: schedule.rules, capacity }
  }))
  return { regions, points, schedules: Object.fromEntries(details.map(p => [p.id, p.rules])),
    capacity: details.flatMap(p => p.capacity) }
}
