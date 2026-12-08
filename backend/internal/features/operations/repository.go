// Package operations реализует приём операций ПВЗ.
package operations

import (
	"context"
	"fmt"
	"time"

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

// Insert сохраняет операцию и возвращает false без ошибки, если её ID уже есть.
func (r *Repository) Insert(ctx context.Context, event Event) (bool, error) {
	const query = `
		INSERT INTO operations (op_id, pvz_code, occurred_at, operation_type, source, is_cancelled, created_by_user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (op_id) DO NOTHING
	`

	tag, err := r.pool.Exec(ctx, query,
		event.ID, event.PVZCode, event.OccurredAt, event.Type, event.Source, event.IsCancelled, event.CreatedByUserID,
	)
	if err != nil {
		return false, fmt.Errorf("insert operation: %w", err)
	}

	return tag.RowsAffected() == 1, nil
}

// IsOpenAt проверяет, работал ли ПВЗ в указанный момент по московскому времени.
func (r *Repository) IsOpenAt(ctx context.Context, pvzCode string, occurredAt time.Time) (bool, error) {
	const query = `
		WITH event_time AS (
			SELECT $2::timestamptz AT TIME ZONE 'Europe/Moscow' AS local_ts
		)
		SELECT EXISTS (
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

	var open bool
	if err := r.pool.QueryRow(ctx, query, pvzCode, occurredAt).Scan(&open); err != nil {
		return false, fmt.Errorf("check PVZ opening hours: %w", err)
	}

	return open, nil
}

// ExistsByID проверяет, сохранена ли операция с указанным ID.
func (r *Repository) ExistsByID(ctx context.Context, operationID string) (bool, error) {
	const query = `SELECT EXISTS (SELECT 1 FROM operations WHERE op_id=$1)`

	var exists bool
	if err := r.pool.QueryRow(ctx, query, operationID).Scan(&exists); err != nil {
		return false, fmt.Errorf("check operation existence: %w", err)
	}

	return exists, nil
}
