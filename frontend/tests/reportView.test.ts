import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {
  hourlySlots,
  reportHourStart,
  formatPercent,
  loadSummary,
  formatLoadSummary,
} from '../src/lib/reportView.ts';
import { getLoadStatus, getStatus, getLoad } from '../src/lib/load.ts';
import { loadReportPath } from '../src/services/monitorApi.ts';
import type { LoadRow } from '../src/services/monitorApi.ts';
import type { Pvz } from '../src/types.ts';

const rows: LoadRow[] = [
  { pvz_id: 'PVZ-001', date: '2026-07-01', hour: 18, ops: 2, capacity: 1, load: 200 },
  { pvz_id: 'PVZ-001', date: '2026-07-01', hour: 19, ops: 0, capacity: 1, load: 0 },
  { pvz_id: 'PVZ-001', date: '2026-07-01', hour: 20, ops: 1, capacity: 4, load: 25 },
];

test('T1: 200%, 0% и 25% различимы, перегружен только час 18', () => {
  assert.deepEqual(
    rows.map((r) => r.load),
    [200, 0, 25],
  );
  assert.deepEqual(
    rows.filter((r) => r.load !== null && r.load > 100).map((r) => r.hour),
    [18],
  );
  assert.equal(getLoadStatus(0), 'normal');
  assert.equal(getLoadStatus(100), 'busy');
  assert.equal(getLoadStatus(200), 'overloaded');
});

test('часовая сетка отличает закрытый час от рабочего с 0% и неизвестной мощности', () => {
  const slots = hourlySlots(rows, '2026-07-01', '2026-07-01');
  assert.equal(slots.length, 24);
  assert.equal(slots[9].row, undefined); // закрытый час: строки нет
  assert.equal(slots[19].row?.load, 0); // рабочий час с нулём операций
  const unknown: LoadRow = {
    pvz_id: 'PVZ-001',
    date: '2026-07-01',
    hour: 21,
    ops: 3,
    capacity: null,
    load: null,
  };
  const withUnknown = hourlySlots([...rows, unknown], '2026-07-01', '2026-07-01');
  assert.equal(withUnknown[21].row?.load, null);
  assert.notEqual(withUnknown[21].row, undefined);
  assert.equal(getLoadStatus(null), 'unknown');
});

test('hour_start собирается в московском времени независимо от таймзоны браузера', () => {
  assert.equal(reportHourStart(rows[0]), '2026-07-01T18:00:00+03:00');
});

test('проценты форматируются по-русски без потери дробной части T2', () => {
  assert.equal(formatPercent(200), '200%');
  assert.equal(formatPercent(42.857142857).replace(' ', ' ').replace(' ', ' '), '42,86%');
});

test('серверный load_percent важнее локальной формулы, границы цветов совпадают с дашбордом', () => {
  const base: Pvz = {
    id: 'PVZ-001',
    name: 'Т',
    address: 'А',
    region: 'ЦАО',
    coordinates: null,
    operations: 0,
    capacity: 100,
    isOpen: true,
  };
  assert.equal(getStatus({ ...base, loadPercent: 200 }), 'overloaded');
  assert.equal(getStatus({ ...base, loadPercent: 70 }), 'busy');
  assert.equal(getStatus({ ...base, loadPercent: 100 }), 'busy');
  assert.equal(getStatus({ ...base, loadPercent: 69.9 }), 'normal');
  assert.equal(getStatus({ ...base, loadPercent: null }), 'unknown');
  assert.equal(getStatus({ ...base, loadPercent: 200, isOpen: false }), 'closed');
  assert.equal(getLoad({ ...base, loadPercent: 42.86 }), 0.4286);
});

test('сводка T2: PVZ-101 за 6–12 июля — 5 перегрузок, пик 150% в 19:00 по будням', () => {
  const csv = fs.readFileSync(
    new URL('../../data/sample/expected-load-t2.csv', import.meta.url),
    'utf8',
  );
  const rows = csv
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const [pvz_id, date, hour, ops, capacity, load] = line.split(',');
      return {
        pvz_id,
        date,
        hour: Number(hour),
        ops: Number(ops),
        capacity: Number(capacity),
        load: load === '' ? null : Number(load),
      };
    });
  const summary = loadSummary(rows.filter((r) => r.pvz_id === 'PVZ-101'));
  assert.equal(summary.overloadedHours, 5);
  assert.equal(summary.maxLoad, 150);
  assert.equal(summary.peakHour, 19);
  assert.equal(summary.peakDayKind, 'по будням');
  assert.equal(
    formatLoadSummary(summary),
    '5 перегруженных часов · пик 150% в 19:00 по будням',
  );
  // ровно 100% не считается перегрузкой
  const hundred = loadSummary([
    { pvz_id: 'X', date: '2026-07-06', hour: 20, ops: 4, capacity: 4, load: 100 },
  ]);
  assert.equal(hundred.overloadedHours, 0);
  assert.equal(hundred.maxLoad, 100);
  // нет данных о загрузке
  const empty = loadSummary([
    { pvz_id: 'X', date: '2026-07-06', hour: 20, ops: 4, capacity: null, load: null },
  ]);
  assert.equal(empty.overloadedHours, 0);
  assert.equal(empty.maxLoad, null);
  assert.ok(formatLoadSummary(empty).includes('данных о загрузке нет'));
});

test('CSV-запрос повторяет фильтры JSON-запроса и добавляет format=csv', () => {
  const filters = {
    from: '2026-07-01',
    to: '2026-07-01',
    pvz_id: 'PVZ-001',
    region_id: 'test',
    type: 'return' as const,
  };
  const json = new URL(loadReportPath(filters), 'http://x');
  const csv = new URL(loadReportPath(filters, true), 'http://x');
  assert.equal(csv.pathname, '/reports/load');
  assert.equal(csv.searchParams.get('format'), 'csv');
  for (const [key, value] of Object.entries(filters)) {
    assert.equal(json.searchParams.get(key), value);
    assert.equal(csv.searchParams.get(key), value);
  }
  const all = new URL(
    loadReportPath({ ...filters, pvz_id: '', region_id: '', type: '' }),
    'http://x',
  );
  assert.equal(all.searchParams.has('pvz_id'), false);
  assert.equal(all.searchParams.has('type'), false);
});
