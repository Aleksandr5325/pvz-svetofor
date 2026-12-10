CREATE TABLE email_jobs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    alert_id BIGINT NOT NULL REFERENCES load_alerts (id),
    recipient_email TEXT NOT NULL CHECK (
        recipient_email <> '' AND recipient_email = lower(btrim(recipient_email))
    ),
    kind TEXT NOT NULL CHECK (kind IN ('overload', 'reaction_overdue')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    last_error TEXT,
    sent_at TIMESTAMPTZ,

    UNIQUE (alert_id, recipient_email, kind)
);

CREATE INDEX email_jobs_pending_idx
    ON email_jobs (next_attempt_at, id)
    WHERE sent_at IS NULL;