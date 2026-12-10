INSERT INTO regions (code, name)
VALUES ('test', 'Тестовый регион');

INSERT INTO pvz (code, region_code, name, address, opened_on)
VALUES ('PVZ-001', 'test', 'Тестовый ПВЗ', 'Тестовый адрес', '2026-07-01');

INSERT INTO pvz_schedule (pvz_code, day_of_week, open_time, close_time)
VALUES ('PVZ-001', 3, '18:00', '21:00');

INSERT INTO pvz_capacity_history (pvz_code, effective_from, ops_per_hour)
VALUES
    ('PVZ-001', '2026-07-01T18:00:00+03:00', 1),
    ('PVZ-001', '2026-07-01T20:00:00+03:00', 4);
