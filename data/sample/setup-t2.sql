BEGIN;

INSERT INTO regions (code, name)
VALUES ('demo-t2', 'Район T2')
ON CONFLICT (code) DO NOTHING;

INSERT INTO pvz (code, region_code, name, address, opened_on, latitude, longitude)
VALUES
    ('PVZ-101', 'demo-t2', 'ПВЗ Север', 'Тестовая улица, 1', '2026-07-06', 55.7556, 37.6173),
    ('PVZ-102', 'demo-t2', 'ПВЗ Юг', 'Тестовая улица, 2', '2026-07-06', 55.7580, 37.6202)
ON CONFLICT (code) DO UPDATE
SET latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude
WHERE pvz.region_code = EXCLUDED.region_code AND pvz.latitude IS NULL;

INSERT INTO pvz_schedule (pvz_code, day_of_week, open_time, close_time)
SELECT p.code, g.day, TIME '18:00', TIME '21:00'
FROM pvz AS p
CROSS JOIN generate_series(1, 7) AS g(day)
WHERE p.code IN ('PVZ-101', 'PVZ-102') AND p.region_code = 'demo-t2'
ON CONFLICT (pvz_code, day_of_week) DO NOTHING;

INSERT INTO pvz_capacity_history (pvz_code, effective_from, ops_per_hour)
SELECT code, TIMESTAMPTZ '2026-07-06 00:00:00+03:00', 4
FROM pvz
WHERE code IN ('PVZ-101', 'PVZ-102') AND region_code = 'demo-t2'
ON CONFLICT (pvz_code, effective_from) DO NOTHING;

INSERT INTO users (full_name, email, password_hash, role, region_code)
VALUES
    ('Супервайзер T2', 'supervisor-t2@pvz.demo',
     '$2y$10$49JsatQpAjiDEUCi83zsgeHztnMn.A3FFFE4DxohRCC/RN0tVrDS.', 'supervisor', 'demo-t2'),
    ('Импорт данных T2', 'loader-t2@pvz.demo',
     '$2y$10$3BcFQCpfbFOlkZf6YPy7JOf0XqIIFAN1U8NSayxnF2evWLYROUmou', 'admin', NULL)
ON CONFLICT (email) DO NOTHING;

COMMIT;
