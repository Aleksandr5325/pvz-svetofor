import { useCallback, useState } from 'react';
import { useApiQuery, errorMessage } from '../hooks/useApiQuery';
import { fetchAction, planAction, type OverloadHour } from '../services/monitorApi';
import { moscowTime } from '../lib/reportView';
import { RequestError } from './RequestError';
import { Skeleton } from './Skeleton';

export function OverloadMeasure({
  hour,
  onClose,
}: {
  hour: OverloadHour;
  onClose?: () => void;
}) {
  const key = `action:${hour.pvz_id}:${hour.hour_start}`;
  const request = useCallback(
    (signal: AbortSignal) => fetchAction(hour, signal),
    [hour.pvz_id, hour.hour_start],
  );
  const { data, loading, error, reload } = useApiQuery(key, request);
  const [measure, setMeasure] = useState('Позвать второго оператора');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  async function save() {
    setSaving(true);
    setSaveError('');
    try {
      await planAction(hour, measure.trim());
      reload();
    } catch (reason) {
      setSaveError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="panel-inspector my-3"
      id="overload-measure"
      aria-label="Мера по перегрузке"
    >
      <div className="d-flex justify-content-between align-items-start">
        <h2 className="h5 mb-2">
          Мера по перегрузке · {hour.pvz_id} · {moscowTime(hour.hour_start)}
        </h2>
        {onClose && (
          <button className="btn btn-sm btn-outline-secondary" onClick={onClose}>
            Закрыть
          </button>
        )}
      </div>
      {loading && <Skeleton label="Проверяем сохранённую меру…" rows={2} />}
      {error && <RequestError message={error} retry={reload} />}
      {saveError && (
        <RequestError
          message={saveError}
          retry={saving ? undefined : () => void save()}
        />
      )}
      {!loading && !error && data && (
        <div className="alert alert-success mb-0" role="status">
          Мера запланирована: {data.measure} · {moscowTime(data.planned_at)}
        </div>
      )}
      {!loading && !error && data === null && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!saving && measure.trim()) void save();
          }}
        >
          <label className="form-label" htmlFor="measure-text">
            Мера
          </label>
          <input
            id="measure-text"
            className="form-control mb-2"
            required
            disabled={saving}
            value={measure}
            onChange={(e) => setMeasure(e.target.value)}
          />
          <button className="btn btn-primary" disabled={saving || !measure.trim()}>
            {saving ? 'Сохраняем…' : 'Запланировать меру'}
          </button>
        </form>
      )}
    </section>
  );
}
