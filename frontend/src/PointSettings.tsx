import { useState } from 'react'
import { days, initialWeek } from './directories'
import type { Capacity, Point, Rule } from './directories'

type Props = {
  point: Point
  schedule?: Rule[]
  history: Capacity[]
  saveWeek: (week: Rule[]) => void
  addCapacity: (record: Capacity) => Promise<boolean>
}

export function PointSettings({ point, schedule, history, saveWeek, addCapacity }: Props) {
  const [week, setWeek] = useState(() => initialWeek().map(day =>
    schedule?.find(rule => rule.day_of_week === day.day_of_week) ?? { ...day, is_day_off: schedule !== undefined }
  ))
  const [error, setError] = useState('')

  function update(day: number, change: Partial<Rule>) {
    setError('')
    setWeek(week.map(rule => rule.day_of_week === day ? { ...rule, ...change } : rule))
  }

  return <section className="panel-workspace admin-panel mt-3">
    <h2>{point.name}</h2>
    <p className="text-secondary">{point.address} · {point.id}</p>
    <div className="row g-4">
      <form className="col-lg-6" onSubmit={event => {
        event.preventDefault()
        const invalid = week.find(rule => !rule.is_day_off && rule.close_time <= rule.open_time)
        if (invalid) {
          setError(days[invalid.day_of_week - 1] + ' — закрытие должно быть позже открытия.')
          return
        }
        saveWeek(week)
      }}>
        <h3>Расписание</h3>
        <table className="table align-middle"><thead><tr>
          <th>День</th><th>С</th><th>До</th><th>Выходной</th>
        </tr></thead><tbody>{week.map(rule => {
          const day = rule.day_of_week
          const label = days[day - 1]
          return <tr key={day}><th>{label}</th>
            <td><input aria-label={label + ' открытие'} className="form-control" type="time" required disabled={rule.is_day_off} value={rule.open_time} onChange={e => update(day, { open_time: e.target.value })}/></td>
            <td><input aria-label={label + ' закрытие'} className="form-control" type="text" placeholder="21:00" pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00" required disabled={rule.is_day_off} value={rule.close_time} onChange={e => update(day, { close_time: e.target.value })}/></td>
            <td><input aria-label={label + ' выходной'} className="form-check-input" type="checkbox" checked={rule.is_day_off} onChange={e => update(day, { is_day_off: e.target.checked, open_time: rule.open_time || '09:00', close_time: rule.close_time || '21:00' })}/></td>
          </tr>
        })}</tbody></table>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <button className="btn btn-primary">Сохранить расписание</button>
      </form>
      <div className="col-lg-6">
        <h3>Пропускная способность</h3>
        <form onSubmit={async event => {
          event.preventDefault()
          const form = event.currentTarget
          const fields = new FormData(form)
          const record = {
            id: crypto.randomUUID(), pvz_id: point.id,
            effective_from: new Date(String(fields.get('date'))).toISOString(),
            ops_per_hour: Number(fields.get('rate'))
          }
          if (await addCapacity(record)) form.reset()
        }}>
          <label>Действует с (время браузера)<input className="form-control" type="datetime-local" name="date" required/></label>
          <label>Операций в час<input className="form-control" type="number" min="1" step="1" name="rate" required/></label>
          <button className="btn btn-primary">Добавить значение</button>
        </form>
        <h3 className="mt-4">История мощности</h3>
        {history.length === 0 ? <p>Записей пока нет.</p> :
          <table className="table"><thead><tr><th>Действует с</th><th>Операций/ч</th></tr></thead>
          <tbody>{history.map(row => <tr key={row.id}><td>{new Date(row.effective_from).toLocaleString('ru-RU')}</td><td>{row.ops_per_hour}</td></tr>)}</tbody></table>}
      </div>
    </div>
  </section>
}
