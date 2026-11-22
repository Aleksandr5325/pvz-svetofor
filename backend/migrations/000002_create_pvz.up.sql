CREATE TABLE pvz (
    code TEXT PRIMARY KEY CHECK (code ~ '^[A-Za-z0-9_-]{2,50}$'),
    region_code TEXT NOT NULL REFERENCES regions (code),
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    address TEXT NOT NULL CHECK (btrim(address) <> ''),
    opened_on DATE NOT NULL,
    closed_on DATE,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    CONSTRAINT pvz_valid_dates CHECK (closed_on >= opened_on),
    CONSTRAINT pvz_valid_coordinates CHECK (
        (latitude IS NULL AND longitude IS NULL)
        OR (
            latitude IS NOT NULL AND longitude IS NOT NULL
            AND latitude BETWEEN -90 AND 90
            AND longitude BETWEEN -180 AND 180
        )
    )
);

CREATE INDEX pvz_region_code_idx ON pvz (region_code);
