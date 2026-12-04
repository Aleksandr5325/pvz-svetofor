CREATE TABLE users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name TEXT NOT NULL CHECK (btrim(full_name) <> ''),
    email TEXT NOT NULL UNIQUE CHECK (email <> '' AND email = lower(btrim(email))),
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    pvz_code TEXT REFERENCES pvz (code),
    region_code TEXT REFERENCES regions (code),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT users_role_scope_check CHECK (
        (role = 'operator' AND pvz_code IS NOT NULL AND region_code IS NULL)
        OR (role = 'supervisor' AND pvz_code IS NULL AND region_code IS NOT NULL)
        OR (role IN ('analyst', 'admin') AND pvz_code IS NULL AND region_code IS NULL)
    )
);
