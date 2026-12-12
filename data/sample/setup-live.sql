-- Сначала выполните setup-t2.sql в этой же демобазе.
-- Показ 15.12.2026: используем существующие PVZ-101 и PVZ-102 из T2.
-- Недельный график меняет все вторники, поэтому применяйте после сверки эталона T2.
BEGIN;

DO $$
BEGIN
    IF (SELECT count(*) FROM pvz WHERE code IN ('PVZ-101', 'PVZ-102') AND region_code = 'demo-t2') <> 2 THEN
        RAISE EXCEPTION 'Сначала выполните setup-t2.sql. Ожидаются PVZ-101 и PVZ-102 в demo-t2';
    END IF;
END $$;

UPDATE pvz
SET opened_on = LEAST(opened_on, DATE '2026-12-15'),
    closed_on = NULL,
    longitude = CASE code WHEN 'PVZ-101' THEN 37.6173 ELSE 37.6202 END,
    latitude = CASE code WHEN 'PVZ-101' THEN 55.7556 ELSE 55.7580 END
WHERE code IN ('PVZ-101', 'PVZ-102') AND region_code = 'demo-t2';

INSERT INTO pvz_schedule (pvz_code, day_of_week, open_time, close_time, is_day_off)
VALUES ('PVZ-101', 2, TIME '09:00', TIME '20:00', FALSE),
       ('PVZ-102', 2, TIME '09:00', TIME '20:00', FALSE)
ON CONFLICT (pvz_code, day_of_week) DO UPDATE
SET open_time = EXCLUDED.open_time,
    close_time = EXCLUDED.close_time,
    is_day_off = EXCLUDED.is_day_off;

INSERT INTO pvz_capacity_history (pvz_code, effective_from, ops_per_hour)
VALUES ('PVZ-101', TIMESTAMPTZ '2026-12-15 00:00:00+03:00', 120),
       ('PVZ-102', TIMESTAMPTZ '2026-12-15 00:00:00+03:00', 10)
ON CONFLICT (pvz_code, effective_from) DO UPDATE
SET ops_per_hour = EXCLUDED.ops_per_hour;

COMMIT;