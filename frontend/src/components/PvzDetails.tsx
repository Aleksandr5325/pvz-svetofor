import type { Pvz } from '../types';
import { formatLoad, getStatus } from '../lib/load';
import { LoadBadge } from './LoadBadge';
export function PvzDetails({ pvz, onClose }: { pvz: Pvz; onClose: () => void }) {
  return (
    <aside
      className={`panel-inspector pvz-details inspector-enter status-${getStatus(pvz)}`}
      aria-label="Карточка выбранного ПВЗ"
    >
      <div className="pvz-details__head">
        <div>
          <span className="pvz-code">{pvz.id}</span>
          <h2 className="pvz-details__title">{pvz.name}</h2>
          <p className="text-secondary mb-0">
            {pvz.address} · {pvz.region}
          </p>
        </div>
        <button className="btn-close" aria-label="Закрыть карточку" onClick={onClose} />
      </div>
      <LoadBadge pvz={pvz} />
      <p className="mt-3 mb-0">
        {!pvz.isOpen
          ? 'Пункт закрыт в выбранный час. Загрузка не показывается.'
          : pvz.loadPercent !== undefined
            ? pvz.loadPercent === null
              ? 'Для расчёта недостаточно данных. Это не нулевая загрузка.'
              : `Загрузка за текущий час по данным сервера: ${formatLoad(pvz)}.`
            : pvz.operations === null || pvz.capacity === null
              ? 'Для расчёта недостаточно данных. Это не нулевая загрузка.'
              : `${pvz.operations} операций ÷ ${pvz.capacity} операций/ч × 100 = ${formatLoad(pvz)}.`}
      </p>
      <p className="small text-secondary mt-2 mb-0">
        В расчёт входят операции приёмки, выдачи и возврата за выбранный час.
      </p>
    </aside>
  );
}
