import { demoPvz } from '../data/pvz.ts';
import { getPvzList } from '../store/mockDb.ts';
import type { Pvz, User } from '../types.ts';

function waitForDemoResponse(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, 250);

    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener('abort', abort, { once: true });
  });
}

// После согласования API заменяем источник данных здесь, не в компонентах.
export async function getPvz(signal?: AbortSignal): Promise<Pvz[]> {
  await waitForDemoResponse(signal);
  return demoPvz.map((item) => ({ ...item, coordinates: [...item.coordinates] }));
}

// IMITATION of the future GET /api/pvz?scope=role :
// доступ к ПВЗ по роли: оператор → только свои ПВЗ, супервизор → свой регион,
// аналитик → все. Возвращает общий список без изменения метаданных.
export function getPvzByRole(user: User): Pvz[] {
  const all = getPvzList();
  if (user.role === 'operator') return all.filter((p) => user.pvzIds.includes(p.id));
  if (user.role === 'supervisor' && user.region)
    return all.filter((p) => p.region === user.region);
  return all;
}
