import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { request } from './adminApi';
import type { Directories } from './directories';

export interface Settings {
  radius_meters: number;
  low_load_percent: number;
  min_overlap_percent: number;
}

function TaskForm({
  title,
  submit,
  children,
}: {
  title: string;
  submit: (fields: FormData) => Promise<string>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      setMessage(await submit(fields));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Ошибка запроса');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel-workspace admin-panel mb-3" onSubmit={onSubmit}>
      <h2>{title}</h2>
      <fieldset disabled={busy}>{children}</fieldset>
      {message && (
        <p className="mt-2 mb-0" role="status">
          {message}
        </p>
      )}
    </form>
  );
}

export function NetworkSettings() {
  const [settings, setSettings] = useState<Settings>();
  const [error, setError] = useState('');
  useEffect(() => {
    request<Settings>('/network/settings')
      .then(setSettings)
      .catch((e) => setError(e.message));
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!settings) return <p role="status">Загружаем настройки…</p>;
  return (
    <div className="row g-3">
      <div className="col-md-5">
        <TaskForm
          title="Зоны обслуживания"
          submit={async (fields) => {
            const result = await request<Settings>('/network/settings/radius', 'PUT', {
              radius_meters: Number(fields.get('radius')),
            });
            return 'Сохранён радиус ' + result.radius_meters + ' м.';
          }}
        >
          <label>
            Радиус, м
            <input
              className="form-control"
              type="number"
              name="radius"
              required
              min="1"
              max="2147483647"
              defaultValue={settings.radius_meters}
            />
          </label>
          <button className="btn btn-primary">Сохранить радиус</button>
        </TaskForm>
      </div>
      <div className="col-md-7">
        <TaskForm
          title="Пороги анализа"
          submit={async (fields) => {
            const result = await request<Settings>('/network/settings/analysis', 'PUT', {
              low_load_percent: Number(fields.get('low')),
              min_overlap_percent: Number(fields.get('overlap')),
            });
            return (
              'Сохранены пороги ' +
              result.low_load_percent +
              '% и ' +
              result.min_overlap_percent +
              '%.'
            );
          }}
        >
          <label>
            Низкая загрузка, %
            <input
              className="form-control"
              type="number"
              name="low"
              min="0"
              max="100"
              required
              defaultValue={settings.low_load_percent}
            />
          </label>
          <label>
            Минимальное перекрытие, %
            <input
              className="form-control"
              type="number"
              name="overlap"
              min="0"
              max="100"
              required
              defaultValue={settings.min_overlap_percent}
            />
          </label>
          <button className="btn btn-primary">Сохранить пороги</button>
        </TaskForm>
      </div>
    </div>
  );
}

export function Invitations({ data }: { data: Directories }) {
  const [role, setRole] = useState('operator');
  return (
    <TaskForm
      title="Пригласить сотрудника"
      submit={async (fields) => {
        const email = String(fields.get('email')).trim();
        const binding =
          role === 'operator'
            ? { pvz_code: fields.get('point') }
            : role === 'supervisor'
              ? { region_code: fields.get('region') }
              : {};
        const result = await request<{ expires_at: string }>(
          '/auth/invitations',
          'POST',
          { email, role, ...binding },
        );
        return (
          'Приглашение для ' +
          email +
          ' действует до ' +
          new Date(result.expires_at).toLocaleString('ru-RU') +
          ' (местное время).'
        );
      }}
    >
      <label>
        Почта
        <input className="form-control" name="email" type="email" required />
      </label>
      <label>
        Роль
        <select
          className="form-select"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="operator">Оператор</option>
          <option value="supervisor">Супервайзер</option>
          <option value="analyst">Аналитик</option>
        </select>
      </label>
      {role === 'operator' && (
        <label>
          ПВЗ
          <select className="form-select" name="point" required>
            {data.points
              .filter((p) => p.is_active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {role === 'supervisor' && (
        <label>
          Регион
          <select className="form-select" name="region" required>
            {data.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="btn btn-primary">Выдать приглашение</button>
    </TaskForm>
  );
}

type ImportRow = {
  line: number;
  status: 'accepted' | 'duplicate' | 'rejected';
  reason?: string;
};

export function ImportOperations() {
  const [errors, setErrors] = useState<ImportRow[]>([]);
  return (
    <TaskForm
      title="Загрузить операции"
      submit={async (fields) => {
        setErrors([]);
        const { results } = await request<{ results: ImportRow[] }>(
          '/operations/import',
          'POST',
          fields.get('file'),
        );
        const rejected = results.filter((r) => r.status === 'rejected');
        setErrors(rejected);
        return (
          'Принято: ' +
          results.filter((r) => r.status === 'accepted').length +
          ' · Дублей: ' +
          results.filter((r) => r.status === 'duplicate').length +
          ' · Отказов: ' +
          rejected.length
        );
      }}
    >
      <label>
        Файл CSV (до 1 МиБ)
        <input
          className="form-control"
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
        />
      </label>
      <button className="btn btn-primary">Импортировать</button>
      {errors.length > 0 && (
        <table className="table mt-3">
          <thead>
            <tr>
              <th>Строка</th>
              <th>Причина отказа</th>
            </tr>
          </thead>
          <tbody>
            {errors.map((row) => (
              <tr key={row.line}>
                <td>{row.line}</td>
                <td>{row.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TaskForm>
  );
}
