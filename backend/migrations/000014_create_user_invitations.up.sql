CREATE TABLE user_invitations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token_hash BYTEA NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    email TEXT NOT NULL CHECK (email <> '' AND email = lower(btrim(email))),
    role TEXT NOT NULL,
    pvz_code TEXT REFERENCES pvz (code),
    region_code TEXT REFERENCES regions (code),
    created_by_user_id BIGINT NOT NULL REFERENCES users (id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by_user_id BIGINT UNIQUE REFERENCES users (id),

    CONSTRAINT user_invitations_role_scope_check CHECK (
        (role = 'operator' AND pvz_code IS NOT NULL AND region_code IS NULL)
        OR (role = 'supervisor' AND pvz_code IS NULL AND region_code IS NOT NULL)
        OR (role = 'analyst' AND pvz_code IS NULL AND region_code IS NULL)
    ),
    CONSTRAINT user_invitations_valid_period CHECK (expires_at > created_at),
    CONSTRAINT user_invitations_used_check CHECK (
        (used_at IS NULL AND used_by_user_id IS NULL)
        OR (
            used_at IS NOT NULL AND used_by_user_id IS NOT NULL
            AND used_at >= created_at AND used_at < expires_at
        )
    )
);
