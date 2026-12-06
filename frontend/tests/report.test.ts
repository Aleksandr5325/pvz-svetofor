import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getReport, exportCsv } from '../src/services/reportService.ts';
import { getReportRows } from '../src/store/mockDb.ts';

const referencePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../testdata/t1/expected_load.csv',
);

const baseQuery = {
  pvzId: 'PVZ-001',
  from: '2026-07-01',
  to: '2026-07-01',
  region: '',
  operationType: '',
} as const;

test('отчёт: PVZ-001 на 2026-07-01 содержит строки 200%, 0% и 25%', async () => {
  const rows = await getReport({ ...baseQuery });
  const percents = rows.map((r) => r.loadPercent);
  assert.ok(percents.includes(200), 'есть 200%');
  assert.ok(percents.includes(0), 'есть 0%');
  assert.ok(percents.includes(25), 'есть 25%');
});

test('отчёт: строки упорядочены по часу и числовые поля корректны', async () => {
  const rows = await getReport({ ...baseQuery });
  assert.ok(rows.length > 0);
  const hours = rows.map((r) => r.hour);
  assert.deepEqual(
    hours,
    [...hours].sort((a, b) => a - b),
  );
  for (const row of rows)
    assert.equal(
      Math.round((row.operations / row.capacity) * 1000) / 10,
      row.loadPercent,
    );
});

test('CSV: заголовок и содержимое совпадают с эталоном testdata/t1', async () => {
  const rows = await getReport({ ...baseQuery });
  const csv = exportCsv(rows);
  const reference = fs.readFileSync(referencePath, 'utf8');
  assert.equal(csv, reference);
});

test('CSV: экранирование кавычек и CRLF-переводы строк', () => {
  const csv = exportCsv([
    {
      date: '2026-07-01',
      hour: 10,
      operations: 80,
      capacity: 40,
      loadPercent: 200,
    },
  ]);
  assert.equal(
    csv,
    'date,hour,operations,capacity,load_percent\r\n2026-07-01,10,80,40,200',
  );
  const quoted = exportCsv([
    {
      date: 'x,"y"',
      hour: 1,
      operations: 0,
      capacity: 1,
      loadPercent: null,
    },
  ]);
  assert.equal(quoted.split('\r\n')[1], '"x,""y""",1,0,1,');
});

test('отчёт: хранилище напрямую возвращает ряды T1 с нужными часами', () => {
  const rows = getReportRows('PVZ-001', '2026-07-01');
  const byHour = new Map(rows.map((r) => [r.hour, r.loadPercent]));
  assert.equal(byHour.get(10), 200);
  assert.equal(byHour.get(11), 0);
  assert.equal(byHour.get(12), 25);
});
