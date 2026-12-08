CREATE TABLE operation_imports (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    file_sha256 BYTEA NOT NULL CHECK (octet_length(file_sha256) = 32),
    uploaded_by_user_id BIGINT NOT NULL REFERENCES users (id),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_count INTEGER NOT NULL CHECK (accepted_count >= 0),
    duplicate_count INTEGER NOT NULL CHECK (duplicate_count >= 0),
    rejected_count INTEGER NOT NULL CHECK (rejected_count >= 0)
);

CREATE TABLE operation_import_errors (
    import_id BIGINT NOT NULL REFERENCES operation_imports (id),
    line_number INTEGER NOT NULL CHECK (line_number > 0),
    operation_id TEXT,
    raw_fields TEXT[],
    reason TEXT NOT NULL CHECK (btrim(reason) <> ''),
    PRIMARY KEY (import_id, line_number)
);
