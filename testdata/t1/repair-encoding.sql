-- Repair only the original T1 values imported as Windows-1251 instead of UTF-8.
BEGIN;
UPDATE regions SET name = 'Тестовый регион'
WHERE code = 'test'
  AND name = convert_from(convert_to('Тестовый регион', 'UTF8'), 'WIN1251');

UPDATE pvz SET name = 'Тестовый ПВЗ'
WHERE code = 'PVZ-001' AND region_code = 'test'
  AND name = convert_from(convert_to('Тестовый ПВЗ', 'UTF8'), 'WIN1251');

UPDATE pvz SET address = 'Тестовый адрес'
WHERE code = 'PVZ-001' AND region_code = 'test'
  AND address = convert_from(convert_to('Тестовый адрес', 'UTF8'), 'WIN1251');
COMMIT;
