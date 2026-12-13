import { useState, type FormEvent } from 'react';
import type { User } from '../types';
import { usePvz } from '../hooks/usePvz';
import { errorMessage } from '../hooks/useApiQuery';
import {
  operationLabels,
  recordOperation,
  type OperationKind,
} from '../services/monitorApi';
import { RequestError } from '../components/RequestError';

const outcomes = {
  accepted: ['success', 'Операция принята'],
  duplicate: ['warning', 'Дубль: операция уже зарегистрирована'],
  rejected: ['danger', 'Операция отклонена'],
};

export function OperatorPage({ user }: { user: User }) {
  const { items, loading, error: pointsError, reload } = usePvz();
  const pointId = user.pvzIds[0];
  const point = items.find((item) => item.id === pointId);
  const [type, setType] = useState<OperationKind>('in');
  const [identifier, setIdentifier] = useState('');
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof recordOperation>
  > | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit() {
    setResult(null);
    setError('');
    setPending(true);
    try {
      setResult(await recordOperation(identifier.trim(), type));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pointId && identifier.trim() && !pending) void submit();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Регистрация операции</h1>
          <p className="page-sub">ПВЗ и время события определяет сервер.</p>
        </div>
      </div>
      {pointsError && <RequestError message={pointsError} retry={reload} />}
      <div className="row g-3 align-items-start">
        <section className="col-lg-7">
          <form className="panel-workspace workspace-body op-form" onSubmit={onSubmit}>
            <div>
              Мой ПВЗ: <strong>{pointId ?? 'не назначен'}</strong>
              {point && ` · ${point.name}`}
              {loading && ' · загружаем справочник…'}
            </div>
            <fieldset disabled={pending}>
              <legend className="form-label">Тип операции</legend>
              <div className="segmented">
                {(Object.keys(operationLabels) as OperationKind[]).map((kind) => (
                  <label key={kind} className="segment">
                    <input
                      type="radio"
                      name="op-type"
                      checked={kind === type}
                      onChange={() => {
                        setType(kind);
                        setError('');
                      }}
                    />
                    <span>{operationLabels[kind]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Идентификатор операции
              <input
                className="form-control"
                required
                disabled={pending}
                placeholder="Например, ORD-12345"
                value={identifier}
                onChange={(event) => {
                  setIdentifier(event.target.value);
                  setError('');
                }}
              />
            </label>
            <button
              className="btn btn-primary op-submit"
              disabled={pending || !pointId || !identifier.trim()}
            >
              {pending ? 'Отправляем…' : 'Отправить'}
            </button>
          </form>
        </section>
        <section className="col-lg-5">
          <div className="panel-inspector">
            <h2>Итог операции</h2>
            {error && <RequestError message={error} retry={() => void submit()} />}
            {result && (
              <div role="status" className={`alert alert-${outcomes[result.status][0]}`}>
                {outcomes[result.status][1]}: {result.op_id}
                {result.reason && <div>Причина: {result.reason}</div>}
              </div>
            )}
            {!result && !error && (
              <p className="text-secondary">
                После отправки здесь появится ответ сервера.
              </p>
            )}
            <a href="#dashboard">Открыть дашборд</a>
          </div>
        </section>
      </div>
    </>
  );
}
