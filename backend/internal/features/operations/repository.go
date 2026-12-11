// Package operations реализует приём операций ПВЗ.
package operations

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository сохраняет операции в PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий операций.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// operationQueries описывает запросы, общие для пула и транзакции.
type operationQueries interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Insert сохраняет операцию и сообщает, была ли вставлена новая строка.
func (r *Repository) Insert(ctx context.Context, event Event) (bool, error) {
	return insertOperation(ctx, r.pool, event)
}

// insertOperation сохраняет операцию и возвращает false без ошибки, если её ID уже есть.
func insertOperation(ctx context.Context, queries operationQueries, event Event) (bool, error) {
	const query = `
		INSERT INTO operations (op_id, pvz_code, occurred_at, operation_type, source, is_cancelled, created_by_user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (op_id) DO NOTHING
	`

	tag, err := queries.Exec(ctx, query,
		event.ID, event.PVZCode, event.OccurredAt, event.Type, event.Source, event.IsCancelled, event.CreatedByUserID,
	)
	if err != nil {
		return false, fmt.Errorf("insert operation: %w", err)
	}

	return tag.RowsAffected() == 1, nil
}

// IsOpenAt проверяет расписание ПВЗ в момент операции.
func (r *Repository) IsOpenAt(ctx context.Context, pvzCode string, occurredAt time.Time) (bool, error) {
	_, open, err := pvzAvailabilityAt(ctx, r.pool, pvzCode, occurredAt)
	return open, err
}

// pvzAvailabilityAt возвращает признаки существования ПВЗ и работы в указанный момент.
func pvzAvailabilityAt(ctx context.Context, queries operationQueries, pvzCode string, occurredAt time.Time) (bool, bool, error) {
	const query = `
		WITH event_time AS (
			SELECT $2::timestamptz AT TIME ZONE 'Europe/Moscow' AS local_ts
		)
		SELECT EXISTS (SELECT 1 FROM pvz WHERE code = $1), EXISTS (
			SELECT 1
			FROM pvz AS p
			JOIN pvz_schedule AS s ON s.pvz_code = p.code
			CROSS JOIN event_time AS e
			WHERE p.code = $1
				AND p.opened_on <= e.local_ts::date
				AND (p.closed_on IS NULL OR e.local_ts::date < p.closed_on)
				AND s.day_of_week = EXTRACT(ISODOW FROM e.local_ts)
				AND NOT s.is_day_off
				AND s.open_time <= e.local_ts::time
				AND e.local_ts::time < s.close_time
		)
	`

	var pointExists, open bool
	if err := queries.QueryRow(ctx, query, pvzCode, occurredAt).Scan(&pointExists, &open); err != nil {
		return false, false, fmt.Errorf("check PVZ availability: %w", err)
	}

	return pointExists, open, nil
}

// ExistsByID проверяет наличие сохранённой операции по ID.
func (r *Repository) ExistsByID(ctx context.Context, operationID string) (bool, error) {
	return operationExists(ctx, r.pool, operationID)
}

// operationExists проверяет, сохранена ли операция с указанным ID.
func operationExists(ctx context.Context, queries operationQueries, operationID string) (bool, error) {
	const query = `SELECT EXISTS (SELECT 1 FROM operations WHERE op_id=$1)`

	var exists bool
	if err := queries.QueryRow(ctx, query, operationID).Scan(&exists); err != nil {
		return false, fmt.Errorf("check operation existence: %w", err)
	}

	return exists, nil
}

// ImportCSV сохраняет операции и журнал загрузки в одной транзакции.
func (r *Repository) ImportCSV(
	ctx context.Context, rows []csvOperationRow, userID int64, fileHash []byte,
) ([]csvOperationResult, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin CSV import: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	results, err := ingestCSVRows(ctx, tx, rows, userID)
	if err != nil {
		return nil, err
	}

	var accepted, duplicates, rejected int
	for _, row := range results {
		switch row.result.Status {
		case "accepted":
			accepted++
		case "duplicate":
			duplicates++
		case "rejected":
			rejected++
		}
	}

	const insertImport = `
		INSERT INTO operation_imports (
			file_sha256, uploaded_by_user_id, accepted_count, duplicate_count, rejected_count
		)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id
	`
	var importID int64
	if err := tx.QueryRow(ctx, insertImport, fileHash, userID, accepted, duplicates, rejected).Scan(&importID); err != nil {
		return nil, fmt.Errorf("write CSV import journal: %w", err)
	}

	const insertError = `
		INSERT INTO operation_import_errors (import_id, line_number, operation_id, raw_fields, reason)
		VALUES ($1, $2, NULLIF($3, ''), $4, $5)
	`
	for i, row := range results {
		if row.result.Status != "rejected" {
			continue
		}

		fields := rows[i].fields
		operationID := row.result.OperationID
		if operationID == "" && len(fields) > 0 {
			operationID = strings.TrimSpace(fields[0])
		}
		if _, err := tx.Exec(ctx, insertError, importID, row.line, operationID, fields, row.result.Reason); err != nil {
			return nil, fmt.Errorf("write CSV import error for line %d: %w", row.line, err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit CSV import: %w", err)
	}
	return results, nil
}

// ingestLiveOperation обрабатывает операцию и сохраняет запись в журнале или задание на проверку нагрузки.
func (r *Repository) ingestLiveOperation(ctx context.Context, event Event) (IngestResult, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return IngestResult{}, fmt.Errorf("begin operation: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	result, err := ingestOperation(ctx, tx, event)
	if err != nil {
		return IngestResult{}, err
	}

	if result.Status == "accepted" && !event.IsCancelled {
		if err := enqueueLoadAlertCheck(ctx, tx, event); err != nil {
			return IngestResult{}, err
		}
	}

	if result.Status == "rejected" {
		if err := insertOperationRejection(ctx, tx, event, result.Reason); err != nil {
			return IngestResult{}, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return IngestResult{}, fmt.Errorf("commit operation: %w", err)
	}

	return result, nil
}

// insertOperationRejection записывает причину отказа и доступные поля события.
func insertOperationRejection(ctx context.Context, tx pgx.Tx, event Event, reason string) error {
	const query = `
		INSERT INTO operation_rejections (
			source, operation_id, pvz_code, operation_type, occurred_at, created_by_user_id, reason
		)
		VALUES ($1, NULLIF($2, ''), NULLIF($3, ''), NULLIF($4, ''), $5, $6, $7)
	`

	var occurredAt *time.Time
	if !event.OccurredAt.IsZero() {
		occurredAt = &event.OccurredAt
	}

	text := strings.NewReplacer("\x00", "\uFFFD")
	if _, err := tx.Exec(ctx, query,
		event.Source, text.Replace(event.ID), text.Replace(event.PVZCode), text.Replace(event.Type),
		occurredAt, event.CreatedByUserID, reason,
	); err != nil {
		return fmt.Errorf("write operation rejection: %w", err)
	}

	return nil
}

// enqueueLoadAlertCheck ставит проверку ПВЗ за текущий московский час.
func enqueueLoadAlertCheck(ctx context.Context, tx pgx.Tx, event Event) error {
	const query = `
		INSERT INTO load_alert_checks (pvz_code, hour_start)
		SELECT $1, date_trunc('hour', now(), 'Europe/Moscow')
		WHERE date_trunc('hour', $2::timestamptz, 'Europe/Moscow')
			= date_trunc('hour', now(), 'Europe/Moscow')
		ON CONFLICT (pvz_code, hour_start) DO UPDATE
		SET requested_at = EXCLUDED.requested_at
	`

	if _, err := tx.Exec(ctx, query, event.PVZCode, event.OccurredAt); err != nil {
		return fmt.Errorf("enqueue load alert check: %w", err)
	}
	return nil
}

// ListForSync возвращает операции, изменившиеся с указанного момента.
func (r *Repository) ListForSync(ctx context.Context, updatedSince time.Time, pvzCode string) ([]SyncEvent, error) {
	const query = `
		SELECT op_id, pvz_code, occurred_at, operation_type, is_cancelled
		FROM operations
		WHERE updated_at >= $1
		  AND ($2::text = '' OR pvz_code = $2)
		ORDER BY updated_at, op_id
	`

	rows, err := r.pool.Query(ctx, query, updatedSince, pvzCode)
	if err != nil {
		return nil, fmt.Errorf("query operations for 1C: %w", err)
	}

	events, err := pgx.CollectRows(rows, pgx.RowToStructByPos[SyncEvent])
	if err != nil {
		return nil, fmt.Errorf("read operations for 1C: %w", err)
	}
	for i := range events {
		events[i].Timestamp = events[i].Timestamp.UTC()
	}
	return events, nil
}
