import type { Capacity, Directories, Point, Region, Rule } from './directories'

async function send(path: string, method: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {}
  const csv = body instanceof File
  if (body !== undefined) headers['Content-Type'] = csv ? 'text/csv' : 'application/json'
  const response = await fetch(path.startsWith('/auth/') || path === '/operations/import' ? path : '/api/v1' + path, {
    method, headers, credentials: 'same-origin', body: csv ? body : JSON.stringify(body), redirect: 'error'
  })
  if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expired'))
  if (response.status === 401) throw new Error(path === '/auth/login'
    ? 'Сервер отклонил почту или пароль.'
    : 'Нет активной серверной сессии. Для локального HTTP проверьте AUTH_COOKIE_SECURE=false и разрешите cookie в браузере.')
  if (response.status === 403) throw new Error('Сервер отклонил запрос: недостаточно прав.')
  if (!response.ok) {
    const detail = await response.json().catch(() => null)
    throw new Error(detail?.message ? 'Ошибка API: ' + detail.message : 'Ошибка API: HTTP ' + response.status)
  }
  return response
}

export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  return (await send(path, method, body)).json()
}

export async function changeSession(path: '/auth/login' | '/auth/logout', body?: unknown) {
  await send(path, 'POST', body)
}

export async function readDirectories(): Promise<Directories> {
  const [regions, points] = await Promise.all([
    request<Region[]>('/regions'), request<Point[]>('/pvz')
  ])
  const details = await Promise.all(points.map(async point => {
    const path = '/pvz/' + encodeURIComponent(point.id)
    const [schedule, capacity] = await Promise.all([
      request<{ rules: Rule[] }>(path + '/schedule'),
      request<Capacity[]>(path + '/capacity')
    ])
    return { id: point.id, rules: schedule.rules, capacity }
  }))
  return { regions, points, schedules: Object.fromEntries(details.map(p => [p.id, p.rules])),
    capacity: details.flatMap(p => p.capacity) }
}
