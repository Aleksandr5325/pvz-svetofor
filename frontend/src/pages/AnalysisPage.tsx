import { useCallback, useState } from 'react';
import { useApiQuery } from '../hooks/useApiQuery';
import { usePvz } from '../hooks/usePvz';
import { fetchCandidates } from '../services/monitorApi';
import { queryPath } from '../services/api';
import { formatPercent, moscowDate } from '../lib/reportView';
import { addDays } from '../lib/dates';
import { EmptyState } from '../components/EmptyState';
import { PeriodFields } from '../components/PeriodFields';
import { RequestError } from '../components/RequestError';
import { Skeleton } from '../components/Skeleton';
import { ShieldCheckIcon } from '../components/icons';

export function AnalysisPage() {
  const today = moscowDate();
  const [period, setPeriod] = useState(() => ({ from: addDays(today, -6), to: today }));
  const valid = Boolean(period.from && period.to && period.from <= period.to);
  const path = valid ? queryPath('/api/v1/analysis/candidates', period) : '';
  const request = useCallback(
    (signal: AbortSignal) => fetchCandidates(path, signal),
    [path],
  );
  const { data, loading, error, reload } = useApiQuery(path, request);
  const { items: points } = usePvz();
  const names = new Map(points.map((p) => [p.id, p.name]));

  const lists = [
    {
      kind: 'close' as const,
      title: 'Проверить на закрытие',
      hint: 'Низкая загрузка и сильное перекрытие зоны с соседним ПВЗ',
    },
    {
      kind: 'open' as const,
      title: 'Изучить под дополнительный пункт',
      hint: 'Перегруженные ПВЗ без пересечения с соседними зонами',
    },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Анализ сети</h1>
          <p className="page-sub mb-0">
            Кандидаты за период · пороги берутся из настроек сети
          </p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <PeriodFields
            from={period.from}
            to={period.to}
            change={(part, value) => setPeriod((old) => ({ ...old, [part]: value }))}
          />
        </div>
      </div>
      {!valid && <p>Укажите корректный период: дата начала не позже даты окончания.</p>}
      {error && <RequestError message={error} retry={reload} />}
      {loading && !data && (
        <section className="panel-workspace">
          <Skeleton label="Анализируем сеть…" rows={4} />
        </section>
      )}
      {data && !data.has_data && (
        <section className="panel-workspace">
          <EmptyState icon={<ShieldCheckIcon size={28} />} title="Данных за период нет">
            За выбранный период нет рассчитанной загрузки. Измените даты.
          </EmptyState>
        </section>
      )}
      {data && data.has_data && !data.candidates.length && (
        <section className="panel-workspace">
          <EmptyState icon={<ShieldCheckIcon size={28} />} title="Кандидатов нет">
            Данные за период есть, но критериям не соответствует ни один ПВЗ.
          </EmptyState>
        </section>
      )}
      {data &&
        data.has_data &&
        lists.map(({ kind, title, hint }) => {
          const candidates = data.candidates.filter((c) => c.kind === kind);
          return (
            <section key={kind} className="panel-workspace mb-3" aria-label={title}>
              <div className="workspace-body pb-0">
                <h2 className="h5 mb-1">{title}</h2>
                <p className="small text-secondary">{hint}</p>
              </div>
              {candidates.length ? (
                <ul className="journal">
                  {candidates.map((c) => (
                    <li
                      key={c.pvz_id}
                      className={`journal-item status-${kind === 'close' ? 'warning' : 'danger'}`}
                    >
                      <div className="journal-main">
                        <div className="journal-text">
                          <span className="pvz-code">{c.pvz_id}</span>
                          {names.has(c.pvz_id) && ` · ${names.get(c.pvz_id)}`}
                        </div>
                        <div className="journal-meta">{c.reason}</div>
                      </div>
                      <div className="journal-action d-flex align-items-center gap-2">
                        <span
                          className={`load-badge status-${kind === 'close' ? 'normal' : 'overloaded'}`}
                        >
                          Загрузка {formatPercent(c.load)}
                        </span>
                        <span className="load-badge status-unknown">
                          Перекрытие {formatPercent(c.overlap * 100)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="workspace-body text-secondary">Список пуст.</p>
              )}
            </section>
          );
        })}
    </>
  );
}
