CREATE TABLE operations (
    op_id TEXT PRIMARY KEY CHECK (btrim(op_id) <> ''),
    pvz_code TEXT NOT NULL REFERENCES pvz (code),
    occurred_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    operation_type TEXT NOT NULL CHECK (operation_type IN ('in', 'out', 'return')),
    source TEXT NOT NULL CHECK (source IN ('terminal', 'operator', 'csv')),
    is_cancelled BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX operations_pvz_occurred_at_idx
    ON operations (pvz_code, occurred_at);