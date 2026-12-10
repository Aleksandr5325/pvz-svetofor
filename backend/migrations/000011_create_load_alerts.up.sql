CREATE TABLE load_alerts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pvz_code TEXT NOT NULL REFERENCES pvz (code),
    hour_start TIMESTAMPTZ NOT NULL,
    threshold SMALLINT NOT NULL CHECK (threshold IN (90, 100)),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by_user_id BIGINT REFERENCES users (id),
    acknowledgement_comment TEXT,

    UNIQUE (pvz_code, hour_start, threshold),
    CONSTRAINT load_alerts_hour_check
        CHECK (isfinite(hour_start) AND hour_start = date_trunc('hour', hour_start, 'Europe/Moscow')),
    CONSTRAINT load_alerts_acknowledgement_check
        CHECK (
            (acknowledged_at IS NULL AND acknowledged_by_user_id IS NULL AND acknowledgement_comment IS NULL)
            OR (
                acknowledged_at IS NOT NULL
                AND acknowledged_by_user_id IS NOT NULL
                AND acknowledged_at >= created_at
                AND acknowledgement_comment IS NOT NULL
                AND char_length(btrim(acknowledgement_comment)) BETWEEN 1 AND 500
            )
        )
);
