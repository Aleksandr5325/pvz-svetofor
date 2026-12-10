// Package mailqueue отправляет письма из очереди PostgreSQL.
package mailqueue

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// emailJob содержит данные для одного письма.
type emailJob struct {
	id        int64
	recipient string
	kind      string
	pvzCode   string
	hourStart time.Time
	threshold int16
}

// Repository хранит очередь писем в PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий очереди.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// processNext выполняет одну попытку отправки и сохраняет её результат.
func (r *Repository) processNext(
	ctx context.Context,
	send func(context.Context, emailJob) error,
) (bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return false, fmt.Errorf("begin email attempt: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const pick = `
		SELECT j.id, j.recipient_email, j.kind, a.pvz_code, a.hour_start, a.threshold
		FROM email_jobs AS j
		JOIN load_alerts AS a ON a.id = j.alert_id
		WHERE j.sent_at IS NULL AND j.next_attempt_at <= now()
		ORDER BY j.next_attempt_at, j.id
		LIMIT 1
		FOR UPDATE OF j SKIP LOCKED
	`

	var job emailJob
	err = tx.QueryRow(ctx, pick).Scan(
		&job.id, &job.recipient, &job.kind, &job.pvzCode, &job.hourStart, &job.threshold,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("read email job: %w", err)
	}

	sendErr := send(ctx, job)
	var lastError *string
	if sendErr != nil {
		message := sendErr.Error()
		lastError = &message
	}

	const update = `
		UPDATE email_jobs
		SET attempt_count = attempt_count + 1,
		    last_error = $2::text,
		    sent_at = CASE WHEN $2::text IS NULL THEN clock_timestamp() END,
		    next_attempt_at = CASE WHEN $2::text IS NULL THEN next_attempt_at
		                           ELSE clock_timestamp() + interval '1 minute' END
		WHERE id = $1
	`
	if _, err := tx.Exec(ctx, update, job.id, lastError); err != nil {
		return false, fmt.Errorf("update email job %d: %w", job.id, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return false, fmt.Errorf("commit email job %d: %w", job.id, err)
	}
	if sendErr != nil {
		return true, fmt.Errorf("send email job %d: %w", job.id, sendErr)
	}
	return true, nil
}
