// Package alerts хранит оповещения о загрузке ПВЗ.
package alerts

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository сохраняет оповещения о загрузке в PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий оповещений.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// Create возвращает ID нового оповещения и признак вставки.
func (r *Repository) Create(
	ctx context.Context, pvzCode string, hourStart time.Time, threshold int16,
) (int64, bool, error) {
	const query = `
		WITH new_alert AS (
			INSERT INTO load_alerts (pvz_code, hour_start, threshold)
			VALUES ($1, $2, $3)
			ON CONFLICT (pvz_code, hour_start, threshold) DO NOTHING
			RETURNING id, pvz_code, threshold
		), queued_emails AS (
			INSERT INTO email_jobs (alert_id, recipient_email, kind)
			SELECT a.id, u.email, 'overload'
			FROM new_alert AS a
			JOIN pvz AS p ON p.code = a.pvz_code
			JOIN users AS u ON u.region_code = p.region_code
			WHERE a.threshold = 100
				AND u.role = 'supervisor'
				AND u.is_active
		)
		SELECT id FROM new_alert
	`

	var id int64
	err := r.pool.QueryRow(ctx, query, pvzCode, hourStart, threshold).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, fmt.Errorf("create load alert: %w", err)
	}

	return id, true, nil
}

// processNextCheck обрабатывает одно задание под блокировкой строки.
func (r *Repository) processNextCheck(
	ctx context.Context,
	check func(context.Context, string, time.Time) error,
) (bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return false, fmt.Errorf("begin load alert check: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const pick = `
		SELECT pvz_code, hour_start
		FROM load_alert_checks
		ORDER BY requested_at, pvz_code, hour_start
		LIMIT 1
		FOR UPDATE SKIP LOCKED
	`

	var pvzCode string
	var hourStart time.Time
	err = tx.QueryRow(ctx, pick).Scan(&pvzCode, &hourStart)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("read load alert check: %w", err)
	}

	checkCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	checkErr := check(checkCtx, pvzCode, hourStart)
	cancel()

	const complete = `
		DELETE FROM load_alert_checks WHERE pvz_code = $1 AND hour_start = $2
	`
	const retry = `
		UPDATE load_alert_checks
		SET requested_at = clock_timestamp()
		WHERE pvz_code = $1 AND hour_start = $2
	`

	query := complete
	if checkErr != nil {
		query = retry
	}
	if _, err := tx.Exec(ctx, query, pvzCode, hourStart); err != nil {
		return false, fmt.Errorf("update load alert queue: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return false, fmt.Errorf("commit load alert check: %w", err)
	}
	if checkErr != nil {
		return true, fmt.Errorf("check load for %s at %s: %w", pvzCode, hourStart.Format(time.RFC3339), checkErr)
	}
	return true, nil
}

// ListByRegion возвращает оповещения ПВЗ региона от новых к старым.
func (r *Repository) ListByRegion(ctx context.Context, regionCode string) ([]Alert, error) {
	const query = `
		SELECT a.id, a.pvz_code, a.hour_start, a.threshold, a.created_at,
			a.acknowledged_at, a.acknowledged_by_user_id, a.acknowledgement_comment
		FROM load_alerts AS a
		JOIN pvz AS p ON p.code = a.pvz_code
		WHERE p.region_code = $1
		ORDER BY a.created_at DESC, a.id DESC
	`

	rows, err := r.pool.Query(ctx, query, regionCode)
	if err != nil {
		return nil, fmt.Errorf("query load alerts: %w", err)
	}

	items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Alert])
	if err != nil {
		return nil, fmt.Errorf("read load alerts: %w", err)
	}
	return items, nil
}

// Acknowledge отмечает оповещение в указанном регионе и возвращает первую реакцию.
func (r *Repository) Acknowledge(
	ctx context.Context, id int64, regionCode string, userID int64, comment string,
) (Alert, bool, error) {
	const query = `
		UPDATE load_alerts AS a
		SET acknowledged_at = COALESCE(a.acknowledged_at, now()),
			acknowledged_by_user_id = COALESCE(a.acknowledged_by_user_id, $3),
			acknowledgement_comment = COALESCE(a.acknowledgement_comment, $4)
		FROM pvz AS p
		WHERE a.id = $1 AND p.code = a.pvz_code AND p.region_code = $2
		RETURNING a.id, a.pvz_code, a.hour_start, a.threshold, a.created_at,
			a.acknowledged_at, a.acknowledged_by_user_id, a.acknowledgement_comment
	`

	rows, err := r.pool.Query(ctx, query, id, regionCode, userID, comment)
	if err != nil {
		return Alert{}, false, fmt.Errorf("update load alert: %w", err)
	}

	item, err := pgx.CollectOneRow(rows, pgx.RowToStructByPos[Alert])
	if errors.Is(err, pgx.ErrNoRows) {
		return Alert{}, false, nil
	}
	if err != nil {
		return Alert{}, false, fmt.Errorf("read acknowledged alert: %w", err)
	}
	return item, true, nil
}

// enqueueDueReminders ставит в очередь напоминания для оповещений без отметки.
func (r *Repository) enqueueDueReminders(ctx context.Context, cutoff time.Time) error {
	const query = `
		INSERT INTO email_jobs (alert_id, recipient_email, kind)
		SELECT a.id, u.email, 'reaction_overdue'
		FROM load_alerts AS a
		JOIN pvz AS p ON p.code = a.pvz_code
		JOIN users AS u ON u.region_code = p.region_code
		WHERE a.threshold = 100
			AND a.created_at <= $1
			AND a.acknowledged_at IS NULL
			AND u.role = 'supervisor'
			AND u.is_active
			AND NOT EXISTS (
				SELECT 1
				FROM email_jobs AS j
				WHERE j.alert_id = a.id
					AND j.recipient_email = u.email
					AND j.kind = 'reaction_overdue'
			)
		FOR NO KEY UPDATE OF a SKIP LOCKED
		ON CONFLICT (alert_id, recipient_email, kind) DO NOTHING
	`

	if _, err := r.pool.Exec(ctx, query, cutoff); err != nil {
		return fmt.Errorf("enqueue alert reminders: %w", err)
	}
	return nil
}
