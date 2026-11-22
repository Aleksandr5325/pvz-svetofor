CREATE TABLE pvz_schedule (
    pvz_code TEXT NOT NULL REFERENCES pvz (code),
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    open_time TIME,
    close_time TIME,
    is_day_off BOOLEAN NOT NULL DEFAULT FALSE,

    PRIMARY KEY (pvz_code, day_of_week),

    CONSTRAINT pvz_schedule_valid_hours CHECK (
        (is_day_off AND open_time IS NULL AND close_time IS NULL)
        OR (
            NOT is_day_off
            AND open_time IS NOT NULL
            AND close_time IS NOT NULL
            AND open_time < close_time
        )
    )
);