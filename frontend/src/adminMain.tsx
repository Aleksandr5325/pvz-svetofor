import { useState } from 'react'
import type { FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import 'bootstrap/dist/css/bootstrap.min.css'
import './style.css'
import { loadDirectories, saveDirectories } from './directories'
import type { Directories } from './directories'
import { PointSettings } from './PointSettings'
import { request, readDirectories } from './adminApi'

function Field({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string }) {
  return <label>{label}<input className="form-control" name={name} defaultValue={defaultValue} required pattern=".*\S.*"/></label>
}

function App({ initial, token }: { initial: Directories; token?: string }) {
  const [data, setData] = useState(initial)
  const [tab, setTab] = useState<'regions' | 'points'>('points')
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState('')
  const point = data.points.find(item => item.id === selected)

  const [busy, setBusy] = useState(false)
  async function save(next: Directories, success: string, send: () => Promise<void>) {
    setBusy(true)
    try {
      if (token) await send()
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
      const timezone = value('timezone')
      try {
        new Intl.DateTimeFormat('ru', { timeZone: timezone })
      } catch {
        setMessage('Проверь часовой пояс. Пример — Europe/Moscow.')
        return
      }
      const regions = [...data.regions, { id, name, timezone }]
      if (await save({ ...data, regions }, 'Регион добавлен.', async () => {
        regions[regions.length - 1] = await request(token!, '/regions', 'POST', { id, name, timezone })
      })) form.reset()
    } else {
      const item = { id, name, region_id: value('region'), address: value('address'), is_active: fields.has('active') }
      const points = [...data.points, item]
      if (await save({ ...data, points }, 'ПВЗ добавлен.', async () => {
        points[points.length - 1] = await request(token!, '/pvz', 'POST', item)
      })) {
        form.reset()
        setSelected(id)
      }
    }
  }

  const isRegion = tab === 'regions'
  return <>
    <header><div className="container py-3 d-flex align-items-center gap-3"><strong>ПВЗ Светофор</strong><span>Администрирование</span><a className="text-white ms-auto" href="./">К мониторингу</a></div></header>
    <main className="container py-4">
      <h1>Справочники</h1>
      <p className="text-secondary">{token ? 'Данные сервера' : <>Данные сохраняются в этом браузере. <a href="?api">Подключиться к API</a></>}</p>
      <fieldset disabled={busy}>
      <nav className="nav nav-underline mb-4" aria-label="Справочники">
        {(['points', 'regions'] as const).map(key => <button key={key} className={'nav-link ' + (key === tab ? 'active' : '')}
          onClick={() => { setTab(key); setMessage('') }}>{key === 'points' ? 'Пункты выдачи' : 'Регионы'}</button>)}
      </nav>
      <p role="status" className={message ? 'alert alert-light border' : 'm-0'}>{message}</p>
      <div className="row g-3">
        <div className="col-lg-8"><section className="panel">
          <h2>{isRegion ? 'Регионы' : 'Пункты выдачи'}</h2>
          <div className="table-responsive"><table className="table align-middle"><thead><tr>
            <th>Код</th><th>Название</th><th>{isRegion ? 'Часовой пояс' : 'Регион'}</th>{!isRegion && <th>Статус</th>}
          </tr></thead><tbody>
            {isRegion ? data.regions.map(region => <tr key={region.id}><td>{region.id}</td><td>{region.name}</td><td>{region.timezone}</td></tr>) :
              data.points.map(item => <tr key={item.id} className={selected === item.id ? 'table-success' : ''}>
                <td>{item.id}</td><td><button className="btn btn-link p-0" onClick={() => { setSelected(item.id); setMessage('') }}>{item.name}</button></td>
                <td>{data.regions.find(region => region.id === item.region_id)?.name}</td><td>{item.is_active ? 'Активен' : 'Закрыт'}</td>
              </tr>)}
          </tbody></table></div>
        </section></div>
        <div className="col-lg-4"><form key={tab} onSubmit={create} className="panel">
          <h2>{isRegion ? 'Новый регион' : 'Новый пункт'}</h2>
          <Field name="id" label="Код"/><Field name="name" label="Название"/>
          {isRegion ? <Field name="timezone" label="Часовой пояс" defaultValue="Europe/Moscow"/> : <>
            <label>Регион<select className="form-select" name="region" required>{data.regions.map(region => <option value={region.id} key={region.id}>{region.name}</option>)}</select></label>
            <Field name="address" label="Адрес"/>
            <label><input className="form-check-input me-2" type="checkbox" name="active" defaultChecked/>Активен</label>
          </>}
          <button className="btn btn-success">{isRegion ? 'Добавить регион' : 'Добавить ПВЗ'}</button>
        </form></div>
      </div>
      {!isRegion && point && <PointSettings key={point.id} point={point}
        schedule={Object.hasOwn(data.schedules, point.id) ? data.schedules[point.id] : undefined}
        history={data.capacity.filter(row => row.pvz_id === point.id).sort((a, b) => b.effective_from.localeCompare(a.effective_from))}
        saveWeek={week => {
          const schedules = { ...data.schedules, [point.id]: week }
          return save({ ...data, schedules }, 'Расписание сохранено.', async () => {
            const result = await request<{ rules: typeof week }>(token!, '/pvz/' + encodeURIComponent(point.id) + '/schedule', 'PUT', { pvz_id: point.id, rules: week })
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
            capacity[capacity.length - 1] = await request(token!, '/pvz/' + encodeURIComponent(point.id) + '/capacity', 'POST', { effective_from, ops_per_hour })
          })
        }}/>
      }
      </fieldset>
    </main>
  </>
}

function Connect() {
  const [session, setSession] = useState<{ token: string; initial: Directories }>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (session) return <App {...session}/>
  return <main className="container py-4"><h1>Подключение к API</h1>
    <form onSubmit={async event => {
      event.preventDefault()
      const token = String(new FormData(event.currentTarget).get('token')).trim()
      setBusy(true)
      try {
        setSession({ token, initial: await readDirectories(token) })
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Ошибка подключения.')
      } finally {
        setBusy(false)
      }
    }}>
      <label>Токен доступа<input type="password" autoComplete="off" className="form-control" name="token" required/></label>
      <button disabled={busy} className="btn btn-success">Подключиться</button>
      <p role="status">{message}</p>
    </form></main>
}

const root = createRoot(document.getElementById('root')!)
try {
  root.render(new URLSearchParams(location.search).has('api') ? <Connect/> : <App initial={loadDirectories()}/>)
} catch {
  root.render(<p role="alert">Не удалось прочитать справочники из хранилища браузера.</p>)
}
