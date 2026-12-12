import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import './style.css'
import { nextPointCode } from './directories'
import type { Directories } from './directories'
import { PointSettings } from './PointSettings'
import { request, readDirectories } from './adminApi'

import { NetworkSettings, Invitations, ImportOperations } from './AdminTools'

const sections = { points: 'Пункты выдачи', regions: 'Регионы', network: 'Настройки сети', invitations: 'Приглашения', csv: 'Импорт операций' }

function Field({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string }) {
  return <label>{label}<input className="form-control" name={name} defaultValue={defaultValue} required pattern=".*\S.*"/></label>
}

function App({ initial }: { initial: Directories }) {
  const [data, setData] = useState(initial)
  const [tab, setTab] = useState<keyof typeof sections>('points')
  const [selected, setSelected] = useState('')
  const [editing, setEditing] = useState('')
  const [message, setMessage] = useState('')
  const point = data.points.find(item => item.id === selected)

  const [busy, setBusy] = useState(false)
  async function save(next: Directories, success: string, send: () => Promise<void>) {
    setBusy(true)
    try {
      await send()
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
    const id = editing || value('id')
    const name = value('name')
    const list = tab === 'regions' ? data.regions : data.points
    if (!editing && list.some(item => item.id === id)) {
      setMessage('Этот код уже занят. Укажи другой код.')
      return
    }
    if (tab === 'regions') {
      if (!/^[a-z0-9_-]{2,50}$/.test(id)) {
        setMessage('Код региона: от 2 до 50 символов — строчные латинские буквы, цифры, дефис или подчёркивание.')
        return
      }
      const timezone = 'Europe/Moscow'
      const regions = editing ? data.regions.map(r => r.id === id ? { id, name, timezone } : r) : [...data.regions, { id, name, timezone }]
      if (await save({ ...data, regions }, editing ? 'Регион изменён.' : 'Регион добавлен.', async () => {
        regions[regions.findIndex(r => r.id === id)] = await request(editing ? '/regions/' + encodeURIComponent(id) : '/regions', editing ? 'PUT' : 'POST', { id, name, timezone })
      })) { form.reset(); setEditing('') }
    } else {
      const item = { id, name, region_id: value('region'), address: value('address'), is_active: fields.has('active') }
      const coordinates: [number, number] | null = value('longitude') && value('latitude') ? [Number(value('longitude')), Number(value('latitude'))] : null
      if (!!value('longitude') !== !!value('latitude')) { setMessage('Укажите обе координаты.'); return }
      const submitter = (event.nativeEvent as SubmitEvent).submitter
      if (editing && submitter?.getAttribute('value') === 'coordinates') {
        if (!coordinates) { setMessage('Укажите обе координаты.'); return }
        const points = [...data.points]
        await save({ ...data, points }, 'Координаты сохранены.', async () => {
          const saved = await request<{ coordinates: [number, number] }>('/pvz/' + encodeURIComponent(id) + '/coordinates', 'PUT', { coordinates })
          const index = points.findIndex(p => p.id === id)
          points[index] = { ...points[index], coordinates: saved.coordinates }
        })
        return
      }
      const points = editing ? data.points.map(p => p.id === id ? { ...item, closed_on: value('closed_on') || null, coordinates } : p) : [...data.points, item]
      if (await save({ ...data, points }, editing ? 'ПВЗ изменён.' : 'ПВЗ добавлен.', async () => {
        points[points.findIndex(p => p.id === id)] = await request(editing ? '/pvz/' + encodeURIComponent(id) : '/pvz', editing ? 'PUT' : 'POST', editing ? { id, name, region_id: item.region_id, address: item.address, closed_on: value('closed_on') || null, coordinates } : { ...item, coordinates })
      })) {
        form.reset()
        setEditing('')
        setSelected(id)
      }
    }
  }

  const isRegion = tab === 'regions'
  const current = isRegion ? data.regions.find(r => r.id === editing) : data.points.find(p => p.id === editing)
  const currentPoint = data.points.find(p => p.id === editing)
  const suggestedCode = isRegion ? '' : nextPointCode(data.points)
  return <>

      <h1>Панель администратора</h1>
      <fieldset disabled={busy}>
      <nav className="nav nav-underline admin-tabs mb-3" aria-label="Разделы панели">
        {(Object.keys(sections) as Array<keyof typeof sections>).map(key => <button key={key} aria-pressed={key === tab} className={'nav-link ' + (key === tab ? 'active' : '')}
          onClick={() => { setTab(key); setEditing(''); setMessage('') }}>{sections[key]}</button>)}
      </nav>
      {tab === 'network' ? <NetworkSettings/> : tab === 'invitations' ? <Invitations data={data}/> : tab === 'csv' ? <ImportOperations/> : <>
      <p role="status" className={message ? 'alert alert-light border' : 'm-0'}>{message}</p>
      <div className="row g-3">
        <div className="col-lg-8"><section className="panel-workspace admin-panel">
          <h2>{isRegion ? 'Регионы' : 'Пункты выдачи'}</h2>
          <div className="table-responsive"><table className="table align-middle"><thead><tr>
            <th>Код</th><th>Название</th><th>{isRegion ? 'Часовой пояс' : 'Регион'}</th>{!isRegion && <th>Статус</th>}
          </tr></thead><tbody>
            {isRegion ? data.regions.map(region => <tr key={region.id}><td className="pvz-code">{region.id}</td><td><button className="btn btn-link p-0" onClick={() => setEditing(region.id)}>{region.name}</button></td><td>{region.timezone}</td></tr>) :
              data.points.map(item => <tr key={item.id} className={selected === item.id ? 'admin-selected' : ''}>
                <td className="pvz-code">{item.id}</td><td><button className="btn btn-link p-0" onClick={() => { setSelected(item.id); setEditing(item.id); setMessage('') }}>{item.name}</button></td>
                <td>{data.regions.find(region => region.id === item.region_id)?.name}</td><td>{item.is_active ? 'Активен' : 'Закрыт'}</td>
              </tr>)}
          </tbody></table></div>
        </section></div>
        <div className="col-lg-4"><form key={tab + editing} onSubmit={create} className="panel-workspace admin-panel">
          <h2>{editing ? 'Редактирование' : isRegion ? 'Новый регион' : 'Новый пункт'}</h2>
          {editing ? <p>Код — {editing}</p> : <Field key={tab + suggestedCode} name="id" label="Код" defaultValue={suggestedCode}/>}
          <Field name="name" label="Название" defaultValue={current?.name}/>
          {isRegion ? <p>Часовой пояс — Europe/Moscow</p> : <>
            <label>Регион<select className="form-select" name="region" required defaultValue={currentPoint?.region_id}>{data.regions.map(region => <option value={region.id} key={region.id}>{region.name}</option>)}</select></label>
            <Field name="address" label="Адрес" defaultValue={currentPoint?.address}/>{editing && <>
<p className="text-secondary">Чтобы закрыть пункт, задайте дату. Операции и история сохранятся.</p><label>Дата закрытия<input className="form-control" type="date" name="closed_on" defaultValue={currentPoint?.closed_on || ''}/></label></>}
<label>Долгота<input className="form-control" name="longitude" type="number" step="any" min="-180" max="180" defaultValue={currentPoint?.coordinates?.[0]}/></label>
<label>Широта<input className="form-control" name="latitude" type="number" step="any" min="-90" max="90" defaultValue={currentPoint?.coordinates?.[1]}/></label>
            {!editing && <label><input className="form-check-input me-2" type="checkbox" name="active" defaultChecked/>Активен</label>}
          </>}
          <button className="btn btn-primary">{editing ? 'Сохранить изменения' : isRegion ? 'Добавить регион' : 'Добавить ПВЗ'}</button>
        {editing && !isRegion && <button type="submit" value="coordinates" className="btn btn-outline-secondary mt-2">Сохранить только координаты</button>}
        {editing && <button type="button" className="btn btn-outline-secondary ms-2" onClick={() => setEditing('')}>Отмена</button>}</form></div>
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
      </>}
      </fieldset>

  </>
}

export function AdminPage() {
  const [data, setData] = useState<Directories>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    readDirectories().then(value => { if (active) setData(value) })
      .catch(reason => { if (active) setError(reason.message) })
    return () => { active = false }
  }, [])
  if (error) return <p role="alert">{error}</p>
  return data ? <App initial={data}/> : <p role="status">Загружаем справочники…</p>
}
