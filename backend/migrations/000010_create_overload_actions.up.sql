CREATE TABLE overload_actions (
    pvz_code TEXT NOT NULL REFERENCES pvz (code),
    hour_start TIMESTAMPTZ NOT NULL,
    measure TEXT NOT NULL,
    planned_by_user_id BIGINT NOT NULL REFERENCES users (id),
    planned_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (pvz_code, hour_start),
    CONSTRAINT overload_actions_hour_check
        CHECK (isfinite(hour_start) AND hour_start = date_trunc('hour', hour_start, 'Europe/Moscow')),
    CONSTRAINT overload_actions_measure_check
        CHECK (char_length(btrim(measure)) BETWEEN 1 AND 500)
);