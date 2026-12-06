import { useEffect, useState } from 'react';
import type { NotificationItem } from '../types';
import { acknowledge, getNotifications } from '../services/notificationService';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { BellIcon, CheckIcon } from '../components/icons';

const severityLabel = { warning: 'Предупреждение', danger: 'Критично' } as const;

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void getNotifications().then((n) => {
      if (alive) {
        setItems(n);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  async function onAcknowledge(id: string) {
    const next = await acknowledge(id);
    setItems(next);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Уведомления</h1>
          <p className="page-sub mb-0">События сети, требующие реакции</p>
        </div>
      </div>

      {loading && (
        <section className="panel-workspace" aria-label="Журнал уведомлений">
          <Skeleton label="Загружаем уведомления…" rows={4} />
        </section>
      )}
      {!loading && items.length === 0 && (
        <section className="panel-workspace" aria-label="Журнал уведомлений">
          <EmptyState icon={<BellIcon size={28} />} title="Уведомлений нет">
            Все события обработаны.
          </EmptyState>
        </section>
      )}
      {!loading && items.length > 0 && (
        <section className="panel-workspace" aria-label="Журнал уведомлений">
          <ul className="journal">
            {items.map((n) => (
              <li
                key={n.id}
                className={`journal-item status-${n.severity}${n.takenMeasures ? ' is-handled' : ''}`}
              >
                <span className={`load-badge status-${n.severity}`}>
                  <span aria-hidden="true" className="status-dot" />
                  {severityLabel[n.severity]}
                </span>
                <div className="journal-main">
                  <div className="journal-text">{n.message}</div>
                  <div className="journal-meta">
                    <span className="pvz-code">{n.pvzId}</span> ·{' '}
                    {new Date(n.created).toLocaleString('ru-RU')}
                    {n.candidate && ' · кандидат на анализ'}
                  </div>
                </div>
                <div className="journal-action">
                  {n.takenMeasures ? (
                    <span className="handled-note">
                      <CheckIcon />
                      Меры приняты
                    </span>
                  ) : (
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => onAcknowledge(n.id)}
                    >
                      <CheckIcon />
                      Принял меры
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <footer className="ops-footnote">
        Мок-уведомления из хранилища. После подключения Go API источником станет{' '}
        <code>GET /api/notifications</code>.
      </footer>
    </div>
  );
}
