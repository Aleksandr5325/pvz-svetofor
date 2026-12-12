import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const types = ['in', 'out', 'return']

async function generate(args) {
  const { values } = parseArgs({ args, options: {
    pvz: { type: 'string' },
    start: { type: 'string', default: new Date().toISOString() },
    'step-seconds': { type: 'string', default: '60' },
    count: { type: 'string', default: '3' },
    profile: { type: 'string', default: types.join(',') },
    file: { type: 'string', default: 'events.json' }
  } })
  const pvz = values.pvz?.trim()
  const start = Date.parse(values.start)
  const step = Number(values['step-seconds'])
  const count = Number(values.count)
  const profile = values.profile.split(',').map(type => type.trim())
  if (!pvz) throw new Error('Укажите код ПВЗ через --pvz.')
  if (!Number.isFinite(start) || !/(Z|[+-]\d{2}:\d{2})$/i.test(values.start))
    throw new Error('Укажите время начала в ISO 8601 с часовым поясом.')
  if (!Number.isSafeInteger(step) || step < 1) throw new Error('Шаг должен быть целым числом секунд больше нуля.')
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new Error('Допустимо от 1 до 500 операций в пакете.')
  if (!profile.every(type => types.includes(type))) throw new Error('Для профиля допустимы in, out, return.')

  const events = Array.from({ length: count }, (_, i) => ({
    op_id: randomUUID(),
    pvz_id: pvz,
    ts: new Date(start + i * step * 1000).toISOString(),
    type: profile[i % profile.length]
  }))
  // Сохранённый пакет нужен для повтора даже после перезапуска программы.
  await writeFile(values.file, JSON.stringify({ events }, null, 2), { flag: 'wx' })
  console.log('Создан пакет:', values.file, 'Операций:', count)
}

async function post(url, key, body) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let response
    try {
      response = await fetch(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/json', 'X-API-Key': key }, body
      })
    } catch (error) {
      if (attempt === 2) throw new Error('Ошибка связи: ' + error.message)
    }
    if (response?.ok) return response.json()
    if (response && (response.status < 500 || attempt === 2)) {
      const requestId = response.headers.get('X-Request-Id')
      throw new Error('Сервер вернул HTTP ' + response.status +
        (requestId ? ' (запрос ' + requestId + ')' : '') +
        (response.status >= 500 ? '. Проверьте terminal ingest failed в окне Go.' : ''))
    }
    console.error('Повторная отправка того же пакета через секунду.')
    await delay(1000)
  }
}

async function send(args) {
  const { values } = parseArgs({ args, options: {
    file: { type: 'string', default: 'events.json' },
    url: { type: 'string', default: 'http://127.0.0.1:8081/operations/events' }
  } })
  const key = process.env.TERMINAL_API_KEY
  if (!key) throw new Error('Задайте TERMINAL_API_KEY, совпадающий с ключом бэкенда.')
  const body = await readFile(values.file, 'utf8')
  const { events } = JSON.parse(body)
  if (!Array.isArray(events) || events.length < 1 || events.length > 500)
    throw new Error('Ожидается пакет от 1 до 500 событий.')
  const ids = new Set(events.map(event => event.op_id))
  if (ids.size !== events.length || [...ids].some(id => typeof id !== 'string' || !id.trim()))
    throw new Error('У каждого события должен быть собственный op_id.')

  await deliver(values.url, key, body, ids)
}

async function deliver(url, key, body, ids) {
  const { results } = await post(url, key, body)
  const totals = { accepted: 0, duplicate: 0, rejected: 0 }
  if (!Array.isArray(results)) throw new Error('В ответе нет списка результатов.')
  for (const result of results) {
    if (!ids.delete(result.op_id) || !Object.hasOwn(totals, result.status))
      throw new Error('Некорректный результат операции в ответе сервера.')
    totals[result.status]++
    if (result.status === 'rejected') console.error(result.op_id, result.reason)
  }
  if (ids.size) throw new Error('Сервер вернул результаты не для всех операций.')
  console.log('Принято:', totals.accepted, 'Повторов:', totals.duplicate, 'Отклонено:', totals.rejected)
  if (totals.rejected) process.exitCode = 1
}

async function live(args) {
  const { values } = parseArgs({ args, options: {
    normal: { type: 'string', default: 'PVZ-101' },
    busy: { type: 'string', default: 'PVZ-102' },
    url: { type: 'string', default: 'http://127.0.0.1:8081/operations/events' }
  } })
  const key = process.env.TERMINAL_API_KEY
  if (!key) throw new Error('Задайте TERMINAL_API_KEY, совпадающий с ключом бэкенда.')
  if (!values.normal.trim() || !values.busy.trim() || values.normal.trim() === values.busy.trim())
    throw new Error('Укажите два разных кода ПВЗ.')
  console.log('Эмулятор запущен. Для остановки нажмите Ctrl+C.')
  process.once('SIGINT', () => { console.log('Эмулятор остановлен.'); process.exit(0) })
  let tick = 0
  while (true) {
    const points = tick % 12 === 0 ? [values.normal, values.busy] : [values.busy]
    const events = points.map(code => ({
      op_id: randomUUID(), pvz_id: code.trim(), ts: new Date().toISOString(),
      type: types[(code === values.normal ? tick / 12 : tick) % types.length]
    }))
    const body = JSON.stringify({ events })
    while (true) {
      try {
        await deliver(values.url, key, body, new Set(events.map(event => event.op_id)))
        break
      } catch (error) {
        console.error(error.message, 'Повтор того же пакета через 5 секунд.')
        await delay(5000)
      }
    }
    tick++
    await delay(5000)
  }
}

try {
  const [command, ...args] = process.argv.slice(2)
  if (command === 'generate') await generate(args)
  else if (command === 'send') await send(args)
  else if (command === 'live') await live(args)
  else throw new Error('Команды: generate --pvz КОД [--file файл], send [--file файл], live [--normal КОД --busy КОД].')
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'Файл уже существует. Для нового пакета укажите другое имя.' : error.message)
  process.exitCode = 1
}
