import { useState } from 'react';
import { useApiQuery, errorMessage } from '../hooks/useApiQuery';
import { acknowledgeNotification, fetchNotifications } from '../services/monitorApi';
import { moscowTime } from '../lib/reportView';
import { EmptyState } from '../components/EmptyState';
import { RequestError } from '../components/RequestError';
import { Skeleton } from '../components/Skeleton';
import { BellIcon, CheckIcon } from '../components/icons';

function reactionLabel(seconds: number): string {
  if (seconds < 60) return `${seconds} с`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} мин ${seconds % 60} с`;
  const hours = Math.floor(minutes / 60);
  return `${hours} ч ${minutes % 60} мин`;
}

export function NotificationsPage() {
  const {
    data: items,
    loading,
    error,
    reload,
  } = useApiQuery('notifications', fetchNotifications, 15000);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [ackError, setAckError] = useState('');

  async function acknowledge(id: number) {
    setPendingId(id);
    setAckError('');
    try {
      await acknowledgeNotification(id, 'Позвали второго оператора');
      reload();
    } catch (reason) {
      setAckError(errorMessage(reason));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Уведомления</h1>
          <p className="page-sub mb-0">
            Пороги загрузки 90% и 100%. Письма по порогу 100% доставляются в Mailpit;
            статус доставки здесь не отображается.
          </p>
        </div>
      </div>
      {ackError && (
        <RequestError
          message={ackError}
          retry={pendingId === null ? reload : undefined}
        />
      )}
      {error && <RequestError message={error} retry={reload} />}
      {loading && !items && (
        <section className="panel-workspace">
          <Skeleton label="Загружаем уведомления…" rows={4} />
        </section>
      )}
      {items && !items.length && (
        <section className="panel-workspace">
          <EmptyState icon={<BellIcon size={28} />} title="Уведомлений нет">
            Пороги загрузки пока не превышены.
          </EmptyState>
        </section>
      )}
      {items && items.length > 0 && (
        <section className="panel-workspace" aria-label="Журнал уведомлений">
          <ul className="journal">
            {items.map((n) => {
              const severity = n.threshold >= 100 ? 'danger' : 'warning';
              return (
                <li
                  key={n.id}
                  className={`journal-item status-${severity}${n.acknowledged_at ? ' is-handled' : ''}`}
                >
                  <span className={`load-badge status-${severity}`}>
                    <span aria-hidden="true" className="status-dot" />
                    Порог {n.threshold}%
                  </span>
                  <div className="journal-main">
                    <div className="journal-text">
                      <span className="pvz-code">{n.pvz_id}</span> · час{' '}
                      {moscowTime(n.hour_start)} (МСК)
                    </div>
                    <div className="journal-meta">Создано {moscowTime(n.created_at)}</div>
                    {n.acknowledged_at && (
                      <div className="journal-meta">
                        Комментарий: «{n.acknowledgement_comment}» · реакция через{' '}
                        {reactionLabel(n.reaction_seconds ?? 0)} (
                        {moscowTime(n.acknowledged_at)})
                      </div>
                    )}
                  </div>
                  <div className="journal-action">
                    {n.acknowledged_at ? (
                      <span className="handled-note">
                        <CheckIcon />
                        Меры приняты
                      </span>
                    ) : (
                      <button
                        className="btn btn-sm btn-primary"
                        disabled={pendingId !== null}
                        onClick={() => void acknowledge(n.id)}
                      >
                        <CheckIcon />
                        {pendingId === n.id ? 'Сохраняем…' : 'Принял меры'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
