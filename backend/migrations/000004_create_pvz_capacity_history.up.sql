CREATE TABLE pvz_capacity_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pvz_code TEXT NOT NULL REFERENCES pvz (code),
    effective_from TIMESTAMPTZ NOT NULL,
    ops_per_hour INTEGER NOT NULL CHECK (ops_per_hour > 0),

    CONSTRAINT pvz_capacity_history_pvz_start_key
        UNIQUE (pvz_code, effective_from)
);