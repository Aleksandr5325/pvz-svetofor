import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDirectories, saveDirectories } from '../src/directories.ts';
import { getPvzByRole } from '../src/services/pvzService.ts';
import { getCell, getReportRows } from '../src/store/mockDb.ts';

test('справочники админки видны в списке и почасовом отчёте', () => {
  const storage = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } });
  try {
    const data = loadDirectories();
    const id = 'PVZ-TEST';
    data.regions.push({ id: 'TEST', name: 'Тест', timezone: 'Europe/Moscow' });
    data.points.push({ id, name: 'Новый', address: 'ул. Мира', region_id: 'TEST', is_active: true });
    data.schedules[id] = [{ day_of_week: 3, open_time: '08:00', close_time: '10:00', is_day_off: false }];
    data.capacity.push({ id: 'c1', pvz_id: id, effective_from: '2026-07-01T09:00:00+03:00', ops_per_hour: 15 });
    saveDirectories(data);
    const user = { id: 's', name: 'С', email: '', role: 'supervisor' as const, pvzIds: [], region: 'Тест' };
    assert.deepEqual(getPvzByRole(user).map(point => point.id), [id]);
    assert.equal(getCell(id, '2026-07-01', 8).capacity, 0);
    assert.equal(getCell(id, '2026-07-01', 9).capacity, 15);
    assert.equal(getCell(id, '2026-07-01', 10).closed, true);
    assert.deepEqual(getReportRows(id, '2026-07-01').map(row => row.hour), [8, 9]);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
  }
});
