BEGIN;

DELETE FROM email_jobs WHERE kind = 'invitation';

DROP INDEX email_jobs_pending_idx;

ALTER TABLE email_jobs
    DROP CONSTRAINT email_jobs_source_check,
    DROP CONSTRAINT email_jobs_invitation_recipient_kind_key,
    DROP COLUMN invitation_id,
    DROP COLUMN invitation_token_ciphertext,
    DROP COLUMN cancelled_at,
    ALTER COLUMN alert_id SET NOT NULL,
    ADD CONSTRAINT email_jobs_kind_check CHECK (kind IN ('overload', 'reaction_overdue'));

CREATE INDEX email_jobs_pending_idx
    ON email_jobs (next_attempt_at, id)
    WHERE sent_at IS NULL;

COMMIT;