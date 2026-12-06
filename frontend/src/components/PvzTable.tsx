import type { Pvz } from '../types';
import { formatLoad } from '../lib/load';
import { LoadBadge } from './LoadBadge';
export function PvzTable({
  items,
  selectedId,
  onSelect,
}: {
  items: Pvz[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="table-responsive table-scroll">
      <table className="table table-hover table-pvz align-middle mb-0">
        <caption className="visually-hidden">
          ПВЗ и их загрузка за демонстрационный час
        </caption>
        <thead>
          <tr>
            <th scope="col">Пункт выдачи</th>
            <th scope="col">Регион</th>
            <th scope="col" className="text-end">
              Операции / мощность
            </th>
            <th scope="col" className="text-end">
              Загрузка
            </th>
            <th scope="col">Состояние</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr
              key={p.id}
              className={selectedId === p.id ? 'table-active' : ''}
              onClick={() => onSelect(p.id)}
            >
              <td>
                <button
                  className="pvz-link"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(p.id);
                  }}
                  aria-pressed={selectedId === p.id}
                >
                  {p.name}
                </button>
                <div className="pvz-meta">
                  <span className="pvz-code">{p.id}</span>
                  <span>{p.address}</span>
                </div>
              </td>
              <td>{p.region}</td>
              <td className="text-end tabular">
                {p.isOpen ? `${p.operations ?? '—'} / ${p.capacity ?? '—'}` : '—'}
              </td>
              <td className="text-end fw-semibold tabular">{formatLoad(p)}</td>
              <td>
                <LoadBadge pvz={p} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
