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
  const [editingId, setEditingId] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [ackError, setAckError] = useState('');

  function openForm(id: number) {
    setEditingId(id);
    setComment('');
    setAckError('');
  }

  function closeForm() {
    setEditingId(null);
    setAckError('');
  }

  const trimmed = comment.trim();
  const commentValid = trimmed.length >= 1 && trimmed.length <= 500;

  async function save(id: number) {
    if (saving || !commentValid) return;
    setSaving(true);
    setAckError('');
    try {
      await acknowledgeNotification(id, trimmed);
      closeForm();
      reload();
    } catch (reason) {
      setAckError(errorMessage(reason));
    } finally {
      setSaving(false);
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
              const editing = editingId === n.id;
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
                    {editing && (
                      <form
                        className="mt-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void save(n.id);
                        }}
                      >
                        <label className="form-label" htmlFor={`ack-comment-${n.id}`}>
                          Что сделали?
                        </label>
                        <textarea
                          id={`ack-comment-${n.id}`}
                          className="form-control mb-2"
                          rows={2}
                          maxLength={500}
                          disabled={saving}
                          value={comment}
                          onChange={(event) => {
                            setComment(event.target.value);
                            setAckError('');
                          }}
                          placeholder="Например: позвали второго оператора"
                        />
                        {ackError && (
                          <div className="alert alert-danger py-2" role="alert">
                            {ackError}
                          </div>
                        )}
                        <div className="d-flex gap-2">
                          <button
                            type="submit"
                            className="btn btn-sm btn-primary"
                            disabled={saving || !commentValid}
                          >
                            {saving ? 'Сохраняем…' : 'Сохранить'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            disabled={saving}
                            onClick={closeForm}
                          >
                            Отмена
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                  <div className="journal-action">
                    {n.acknowledged_at ? (
                      <span className="handled-note">
                        <CheckIcon />
                        Меры приняты
                      </span>
                    ) : (
                      !editing && (
                        <button
                          className="btn btn-sm btn-primary"
                          disabled={saving}
                          onClick={() => openForm(n.id)}
                        >
                          <CheckIcon />
                          Принял меры
                        </button>
                      )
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
