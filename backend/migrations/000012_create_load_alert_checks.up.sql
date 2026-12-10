CREATE TABLE load_alert_checks (
    pvz_code TEXT NOT NULL REFERENCES pvz (code),
    hour_start TIMESTAMPTZ NOT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (pvz_code, hour_start)
);
