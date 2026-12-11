CREATE TABLE operation_rejections (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source TEXT NOT NULL CHECK (source IN ('terminal', 'operator')),
    operation_id TEXT,
    pvz_code TEXT,
    operation_type TEXT,
    occurred_at TIMESTAMPTZ,
    created_by_user_id BIGINT REFERENCES users (id) ON DELETE SET NULL,
    reason TEXT NOT NULL CHECK (btrim(reason) <> ''),
    rejected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX operation_rejections_recent_idx
    ON operation_rejections (rejected_at DESC, id DESC);
