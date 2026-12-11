BEGIN;

CREATE TABLE network_settings (
    id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    radius_meters INTEGER NOT NULL DEFAULT 1000 CHECK (radius_meters > 0)
);

INSERT INTO network_settings DEFAULT VALUES;

COMMIT;