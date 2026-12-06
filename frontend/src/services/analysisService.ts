// Мок-сервис аналитики (Should FE-07). Имитирует GET /api/analysis/candidates:
// ПВЗ, который перегружен больше чем в N% рабочих часов, или долго закрыт.
import { getCell, getPvzList, isPvzClosed, workingHours } from '../store/mockDb.ts';
import { eachDate } from '../lib/dates.ts';
import type { Pvz } from '../types.ts';

export interface CandidatePvz {
  pvzId: string;
  reason: string;
}

const OVERLOAD_SHARE_PERCENT = 15; // N% — порог доли перегруженных часов
const WINDOW_FROM = '2026-07-01';
const WINDOW_TO = '2026-07-03';

// GET /api/analysis/candidates
export async function getCandidatePvz(): Promise<CandidatePvz[]> {
  const candidates: CandidatePvz[] = [];
  for (const pvz of getPvzList()) {
    const reason = candidateReason(pvz);
    if (reason) candidates.push({ pvzId: pvz.id, reason });
  }
  return candidates;
}

function candidateReason(pvz: Pvz): string | null {
  const dates = eachDate(WINDOW_FROM, WINDOW_TO);
  let openWithData = 0;
  let overloaded = 0;
  for (const date of dates) {
    for (const hour of workingHours) {
      const cell = getCell(pvz.id, date, hour);
      if (cell.closed || !cell.hasData) continue;
      openWithData++;
      if ((cell.load as number) > 1) overloaded++;
    }
  }
  const share = openWithData > 0 ? (overloaded / openWithData) * 100 : 0;
  if (openWithData > 0 && share >= OVERLOAD_SHARE_PERCENT)
    return `Перегружен в ${share.toFixed(0)}% рабочих часов: загрузка выше 100% чаще, чем допустимо.`;
  if (isPvzClosed(pvz.id))
    return 'ПВЗ закрыт длительное время — проверьте статус и склад.';
  if (openWithData === 0) return 'Нет данных о загрузке за период — требуется проверка.';
  return null;
}
