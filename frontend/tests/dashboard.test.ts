import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDashboard } from '../src/services/dashboardService.ts';
import * as store from '../src/store/mockDb.ts';

test('дашборд: PVZ-001 на 01.07 — час с 0 операций даёт 0%, а не "нет данных"', async () => {
  const data = await getDashboard('PVZ-001', '2026-07-01', '2026-07-01');
  const zero = data.cells.find((c) => c.hour === 11);
  assert.ok(zero);
  assert.equal(zero.load, 0);
  assert.equal(zero.hasData, true);
  assert.equal(zero.closed, false);
});

test('дашборд: закрытый час и "нет данных" — разные состояния', async () => {
  const data = await getDashboard('PVZ-006', '2026-06-30', '2026-07-01');
  const missing = data.cells.find((c) => c.hour === 10 && c.date === '2026-06-30');
  const closed = data.cells.find((c) => c.hour === 6 && c.date === '2026-07-01');
  assert.ok(missing);
  assert.equal(missing.hasData, false);
  assert.equal(missing.closed, false);
  assert.ok(closed);
  assert.equal(closed.hasData, true);
  assert.equal(closed.closed, true);
  assert.notEqual(missing.closed, closed.closed);
});

test('дашборд: K1 и K2 вычисляются для открытого ПВЗ с данными', async () => {
  const data = await getDashboard('PVZ-001', '2026-07-01', '2026-07-01');
  assert.equal(typeof data.k1, 'number');
  assert.equal(typeof data.k2, 'number');
  assert.ok(data.k1! > 0 && data.k1! <= 200);
  assert.ok(data.k2! >= 0 && data.k2! <= 100);
});

test('дашборд: закрытый ПВЗ не даёт K1/K2, все часы закрыты', async () => {
  const data = await getDashboard('PVZ-005', '2026-07-01', '2026-07-01');
  assert.equal(data.k1, null);
  assert.equal(data.k2, null);
  assert.ok(data.cells.every((c) => c.closed));
});

test('дашборд: рабочий час с ненулевой загрузкой отмечен как данные', async () => {
  const data = await getDashboard('PVZ-001', '2026-07-01', '2026-07-02');
  const hour10 = data.cells.find((c) => c.date === '2026-07-01' && c.hour === 10);
  assert.ok(hour10);
  assert.equal(hour10.load, 2);
  assert.equal(hour10.hasData, true);
});

test('дашборд: K1 — максимальное среднее по скользящему окну двух соседних часов', async () => {
  store.resetStore();
  const data = await getDashboard('PVZ-001', '2026-07-01', '2026-07-01');
  // часы 10 (200%) и 11 (0%) дают среднее 100%; 19 (87.5) и 20 (40) — ~63.75%.
  assert.equal(data.k1, 100);
});
