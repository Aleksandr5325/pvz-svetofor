import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import './style.css'
import { loadDirectories, nextPointCode, saveDirectories } from './directories'
import type { Directories } from './directories'
import { PointSettings } from './PointSettings'
import { request, readDirectories, changeSession } from './adminApi'

function Field({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string }) {
  return <label>{label}<input className="form-control" name={name} defaultValue={defaultValue} required pattern=".*\S.*"/></label>
}

function App({ initial, server }: { initial: Directories; server?: boolean }) {
  const [data, setData] = useState(initial)
  const [tab, setTab] = useState<'regions' | 'points'>('points')
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState('')
  const point = data.points.find(item => item.id === selected)

  const [busy, setBusy] = useState(false)
  async function save(next: Directories, success: string, send: () => Promise<void>) {
    setBusy(true)
    try {
      if (server) await send()
      else saveDirectories(next)
      setData(next)
      setMessage(success)
      return true
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Ошибка сохранения.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    const id = value('id')
    const name = value('name')
    const list = tab === 'regions' ? data.regions : data.points
    if (list.some(item => item.id === id)) {
      setMessage('Этот код уже занят. Укажи другой код.')
      return
    }
    if (tab === 'regions') {
      if (server && !/^[a-z0-9_-]{2,50}$/.test(id)) {
        setMessage('Код региона: от 2 до 50 символов — строчные латинские буквы, цифры, дефис или подчёркивание.')
        return
      }
      const timezone = value('timezone')
      try {
        new Intl.DateTimeFormat('ru', { timeZone: timezone })
      } catch {
        setMessage('Проверь часовой пояс. Пример — Europe/Moscow.')
        return
      }
      const regions = [...data.regions, { id, name, timezone }]
      if (await save({ ...data, regions }, 'Регион добавлен.', async () => {
        regions[regions.length - 1] = await request('/regions', 'POST', { id, name, timezone })
      })) form.reset()
    } else {
      const item = { id, name, region_id: value('region'), address: value('address'), is_active: fields.has('active') }
      const points = [...data.points, item]
      if (await save({ ...data, points }, 'ПВЗ добавлен.', async () => {
        points[points.length - 1] = await request('/pvz', 'POST', item)
      })) {
        form.reset()
        setSelected(id)
      }
    }
  }

  const isRegion = tab === 'regions'
  const suggestedCode = isRegion ? '' : nextPointCode(data.points)
  return <>

      <h1>Справочники</h1>
      <p className="page-sub">{server ? 'Данные сервера' : <>Данные сохраняются в этом браузере. <a href="#admin/api">Подключиться к API</a></>}</p>
      <fieldset disabled={busy}>
      <nav className="nav nav-underline admin-tabs mb-3" aria-label="Справочники">
        {(['points', 'regions'] as const).map(key => <button key={key} aria-pressed={key === tab} className={'nav-link ' + (key === tab ? 'active' : '')}
          onClick={() => { setTab(key); setMessage('') }}>{key === 'points' ? 'Пункты выдачи' : 'Регионы'}</button>)}
      </nav>
      <p role="status" className={message ? 'alert alert-light border' : 'm-0'}>{message}</p>
      <div className="row g-3">
        <div className="col-lg-8"><section className="panel-workspace admin-panel">
          <h2>{isRegion ? 'Регионы' : 'Пункты выдачи'}</h2>
          <div className="table-responsive"><table className="table align-middle"><thead><tr>
            <th>Код</th><th>Название</th><th>{isRegion ? 'Часовой пояс' : 'Регион'}</th>{!isRegion && <th>Статус</th>}
          </tr></thead><tbody>
            {isRegion ? data.regions.map(region => <tr key={region.id}><td className="pvz-code">{region.id}</td><td>{region.name}</td><td>{region.timezone}</td></tr>) :
              data.points.map(item => <tr key={item.id} className={selected === item.id ? 'admin-selected' : ''}>
                <td className="pvz-code">{item.id}</td><td><button className="btn btn-link p-0" onClick={() => { setSelected(item.id); setMessage('') }}>{item.name}</button></td>
                <td>{data.regions.find(region => region.id === item.region_id)?.name}</td><td>{item.is_active ? 'Активен' : 'Закрыт'}</td>
              </tr>)}
          </tbody></table></div>
        </section></div>
        <div className="col-lg-4"><form key={tab} onSubmit={create} className="panel-workspace admin-panel">
          <h2>{isRegion ? 'Новый регион' : 'Новый пункт'}</h2>
          <Field key={tab + suggestedCode} name="id" label="Код" defaultValue={suggestedCode}/>
          <Field name="name" label="Название"/>
          {isRegion ? <Field name="timezone" label="Часовой пояс" defaultValue="Europe/Moscow"/> : <>
            <label>Регион<select className="form-select" name="region" required>{data.regions.map(region => <option value={region.id} key={region.id}>{region.name}</option>)}</select></label>
            <Field name="address" label="Адрес"/>
            <label><input className="form-check-input me-2" type="checkbox" name="active" defaultChecked/>Активен</label>
          </>}
          <button className="btn btn-primary">{isRegion ? 'Добавить регион' : 'Добавить ПВЗ'}</button>
        </form></div>
      </div>
      {!isRegion && point && <PointSettings key={point.id} point={point}
        schedule={Object.hasOwn(data.schedules, point.id) ? data.schedules[point.id] : undefined}
        history={data.capacity.filter(row => row.pvz_id === point.id).sort((a, b) => b.effective_from.localeCompare(a.effective_from))}
        saveWeek={week => {
          const schedules = { ...data.schedules, [point.id]: week }
          return save({ ...data, schedules }, 'Расписание сохранено.', async () => {
            const result = await request<{ rules: typeof week }>('/pvz/' + encodeURIComponent(point.id) + '/schedule', 'PUT', { pvz_id: point.id, rules: week })
            schedules[point.id] = result.rules
          })
        }}
        addCapacity={async record => {
          if (data.capacity.some(row => row.pvz_id === point.id && row.effective_from === record.effective_from)) {
            setMessage('На это время уже задана мощность.')
            return false
          }
          const capacity = [...data.capacity, record]
          return save({ ...data, capacity }, 'Мощность добавлена.', async () => {
            const { effective_from, ops_per_hour } = record
            capacity[capacity.length - 1] = await request('/pvz/' + encodeURIComponent(point.id) + '/capacity', 'POST', { effective_from, ops_per_hour })
          })
        }}/>
      }
      </fieldset>

  </>
}

function Connect() {
  const [data, setData] = useState<Directories>()
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    readDirectories().then(value => {
      if (active) {
        sessionStorage.setItem('pvz.admin.source', 'api')
        setData(value)
      }
    }).catch(error => {
      if (active && !String(error.message).startsWith('Нет активной серверной сессии')) setMessage(error.message)
    }).finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [])
  if (checking) return <p role="status">Загружаем справочники…</p>
  if (data) return <>
    <button className="btn btn-outline-secondary mb-2" onClick={async () => {
      try {
        await changeSession('/auth/logout')
        sessionStorage.removeItem('pvz.admin.source')
        setData(undefined)
        location.hash = 'admin'
        setMessage('Сеанс завершён.')
      } catch {
        setMessage('Не удалось завершить сеанс.')
      }
    }}>Выйти из серверной админки</button>
    <p role="status">{message}</p>
    <App initial={data} server/>
  </>
  return <div className="login-page"><section className="panel-workspace admin-panel login-card"><h1>Подключение к API</h1>
    <form onSubmit={async event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      setBusy(true)
      setMessage('Проверяем почту и пароль…')
      try {
        await changeSession('/auth/login', { email: fields.get('email'), password: fields.get('password') })
        setMessage('Вход выполнен. Загружаем справочники…')
        setData(await readDirectories())
        sessionStorage.setItem('pvz.admin.source', 'api')
        setMessage('')
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Ошибка подключения.')
      } finally {
        setBusy(false)
      }
    }}>
      <label>Эл. почта<input type="email" autoComplete="username" className="form-control" name="email" required/></label>
      <label>Пароль<input type="password" autoComplete="current-password" className="form-control" name="password" required/></label>
      <button disabled={busy} className="btn btn-primary">{busy ? 'Подключаемся…' : 'Подключиться'}</button>
      <p role="status">{message}</p>
    </form></section></div>
}

function LocalDirectories() {
  const [initial] = useState(() => {
    try { return loadDirectories() } catch { return null }
  })
  return initial ? <App initial={initial}/> : <p role="alert">Не удалось прочитать справочники из хранилища браузера.</p>
}

export function AdminPage({ api }: { api: boolean }) {
  return api || sessionStorage.getItem('pvz.admin.source') === 'api' ? <Connect/> : <LocalDirectories/>
}
