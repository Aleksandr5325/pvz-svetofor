import { useMemo, useState, type FormEvent } from 'react';
import type { OperationType, SubmitResult, User } from '../types';
import { getPvzByRole } from '../services/pvzService';
import { currentHourLoad, submitOperation } from '../services/operationService';

const typeLabels: Record<OperationType, string> = {
  receipt: 'Приёмка',
  issuance: 'Выдача',
  return: 'Возврат',
};

const today = new Date();
const defaultDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const defaultHour = String(today.getHours()).padStart(2, '0');

export function OperatorPage({ user }: { user: User }) {
  const pvzs = useMemo(() => getPvzByRole(user), [user]);
  const [pvzId, setPvzId] = useState(pvzs[0]?.id ?? '');
  const [type, setType] = useState<OperationType>('receipt');
  const [identifier, setIdentifier] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [hour, setHour] = useState(defaultHour);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [liveLoad, setLiveLoad] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setResult(null);
    setPending(true);
    try {
      const res = await submitOperation({
        pvzId,
        type,
        identifier,
        at: `${date}T${hour}`,
      });
      setResult(res);
      if (res.ok) {
        setLiveLoad(currentHourLoad(pvzId, date, Number(hour)));
        setIdentifier('');
      }
    } finally {
      setPending(false);
    }
  }

  const selectedPvz = pvzs.find((p) => p.id === pvzId);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Регистрация операции</h1>
          <p className="page-sub mb-0">Приёмка, выдача или возврат на вашем ПВЗ</p>
        </div>
      </div>
      <div className="row g-3 align-items-start">
        <div className="col-12 col-lg-7">
          <section className="panel-workspace" aria-label="Форма операции">
            <div className="workspace-body">
              <form onSubmit={onSubmit} noValidate>
                <div className="op-form">
                  <div>
                    <label className="form-label" htmlFor="op-pvz">
                      Мой ПВЗ
                    </label>
                    <select
                      id="op-pvz"
                      className="form-select"
                      value={pvzId}
                      onChange={(e) => setPvzId(e.target.value)}
                    >
                      {pvzs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.id} · {p.name}
                        </option>
                      ))}
                    </select>
                    {user.role === 'operator' && (
                      <div className="small text-secondary mt-1">
                        Доступны только ваши ПВЗ: {user.pvzIds.join(', ')}.
                      </div>
                    )}
                  </div>
                  <fieldset>
                    <legend className="form-label">Тип операции</legend>
                    <div className="segmented">
                      {(Object.keys(typeLabels) as OperationType[]).map((t) => (
                        <label key={t} className="segment">
                          <input
                            type="radio"
                            name="op-type"
                            value={t}
                            checked={type === t}
                            onChange={() => setType(t)}
                          />
                          <span>{typeLabels[t]}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div>
                    <label className="form-label" htmlFor="op-id">
                      Идентификатор (номер заказа/посылки)
                    </label>
                    <input
                      id="op-id"
                      className="form-control"
                      placeholder="Например, ORD-12345"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                    />
                  </div>
                  <div className="row g-3">
                    <div className="col-7">
                      <label className="form-label" htmlFor="op-date">
                        Дата
                      </label>
                      <input
                        id="op-date"
                        type="date"
                        className="form-control"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </div>
                    <div className="col-5">
                      <label className="form-label" htmlFor="op-hour">
                        Час
                      </label>
                      <input
                        id="op-hour"
                        type="number"
                        min={0}
                        max={23}
                        className="form-control"
                        value={hour}
                        onChange={(e) => setHour(e.target.value.padStart(2, '0'))}
                      />
                    </div>
                  </div>
                  <div>
                    <button
                      className="btn btn-primary op-submit w-100"
                      disabled={!pvzId || !identifier || pending}
                    >
                      {pending && <span className="spinner" aria-hidden="true" />}
                      Отправить
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </section>
        </div>
        <div className="col-12 col-lg-5">
          <section className="panel-inspector" aria-label="Итог операции">
            <h2 className="mb-3">Итог операции</h2>
            {selectedPvz && (
              <p className="small text-secondary mb-3">
                <span className="pvz-code">{selectedPvz.id}</span> · {selectedPvz.name}
              </p>
            )}
            {result ? (
              <ResultView result={result} />
            ) : (
              <p className="small text-secondary mb-0">
                После отправки здесь появится результат и текущая загрузка ПВЗ за час.
              </p>
            )}
            {result?.ok && pvzId && liveLoad !== null && (
              <div className="live-load alert alert-success mt-3 inspector-enter">
                Текущая загрузка ПВЗ за час:{' '}
                <strong className="tabular">{liveLoad}%</strong>. Запись обновила дашборд
                и отчёт.
              </div>
            )}
            <p className="small text-secondary mt-4 mb-0">
              Загрузка = операции за час ÷ пропускная способность. Повторный идентификатор
              считается дублем и отклоняется.
            </p>
          </section>
        </div>
      </div>
      <footer className="ops-footnote">
        Мок-сервис операций: запись добавляется в хранилище и видна в дашборде и отчёте.
        Реальная интеграция с <code>POST /api/operations</code> ожидается после
        согласования Go API.
      </footer>
    </div>
  );
}

function ResultView({ result }: { result: SubmitResult }) {
  return (
    <div
      className={
        result.ok
          ? 'alert alert-success inspector-enter'
          : 'alert alert-danger inspector-enter'
      }
      role={result.ok ? 'status' : 'alert'}
    >
      {result.message}
      {!result.ok && result.reason === 'duplicate' && (
        <div className="small">Дубль: идентификатор уже зарегистрирован ранее.</div>
      )}
    </div>
  );
}
