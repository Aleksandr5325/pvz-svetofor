import { getStatus, statusLabels } from '../lib/load';
import type { Pvz } from '../types';
export function LoadBadge({ pvz }: { pvz: Pvz }) {
  const status = getStatus(pvz);
  return (
    <span className={`load-badge status-${status}`}>
      <span aria-hidden="true" className="status-dot" />
      {statusLabels[status]}
    </span>
  );
}
