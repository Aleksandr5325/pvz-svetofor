BEGIN;

ALTER TABLE email_jobs
    ALTER COLUMN alert_id DROP NOT NULL,
    DROP CONSTRAINT email_jobs_kind_check,
    ADD COLUMN invitation_id BIGINT REFERENCES user_invitations (id),
    ADD COLUMN invitation_token_ciphertext BYTEA,
    ADD COLUMN cancelled_at TIMESTAMPTZ,
    ADD CONSTRAINT email_jobs_invitation_recipient_kind_key
        UNIQUE (invitation_id, recipient_email, kind),
    ADD CONSTRAINT email_jobs_source_check CHECK (
        (
            kind IN ('overload', 'reaction_overdue')
            AND alert_id IS NOT NULL
            AND invitation_id IS NULL
            AND invitation_token_ciphertext IS NULL
            AND cancelled_at IS NULL
        )
        OR (
            kind = 'invitation'
            AND alert_id IS NULL
            AND invitation_id IS NOT NULL
            AND (sent_at IS NULL OR cancelled_at IS NULL)
            AND (
                (invitation_token_ciphertext IS NOT NULL)
                = (sent_at IS NULL AND cancelled_at IS NULL)
            )
        )
    );

DROP INDEX email_jobs_pending_idx;

CREATE INDEX email_jobs_pending_idx
    ON email_jobs (next_attempt_at, id)
    WHERE sent_at IS NULL AND cancelled_at IS NULL;

COMMIT;