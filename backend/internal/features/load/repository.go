// Package load рассчитывает почасовую загрузку ПВЗ.
package load

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository читает данные для расчёта загрузки из PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий расчёта загрузки.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// CountOperations считает неотменённые операции ПВЗ за интервал [from, to).
// Пустой operationType означает, что учитываются все типы.
func (r *Repository) CountOperations(
	ctx context.Context, pvzCode string, from, to time.Time, operationType string,
) (int64, error) {
	const query = `
		SELECT count(*)
		FROM operations
		WHERE pvz_code = $1
			AND occurred_at >= $2
			AND occurred_at < $3
			AND NOT is_cancelled
			AND ($4::text = '' OR operation_type = $4)
	`

	var count int64
	if err := r.pool.QueryRow(ctx, query, pvzCode, from, to, operationType).Scan(&count); err != nil {
		return 0, fmt.Errorf("count PVZ operations: %w", err)
	}

	return count, nil
}

// CapacityAt возвращает мощность ПВЗ на указанный момент и признак её наличия.
func (r *Repository) CapacityAt(
	ctx context.Context, pvzCode string, at time.Time,
) (opsPerHour int, found bool, err error) {
	const query = `
		SELECT ops_per_hour
		FROM pvz_capacity_history
		WHERE pvz_code = $1 AND effective_from <= $2
		ORDER BY effective_from DESC
		LIMIT 1
	`

	err = r.pool.QueryRow(ctx, query, pvzCode, at).Scan(&opsPerHour)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, fmt.Errorf("get PVZ capacity: %w", err)
	}

	return opsPerHour, true, nil
}

// WorkingHours возвращает начала рабочих часов ПВЗ за период [from, to).
// Границы периода должны приходиться на начало часа по московскому времени.
func (r *Repository) WorkingHours(
	ctx context.Context, pvzCode string, from, to time.Time, regionCode string,
) ([]time.Time, error) {
	const query = `
		SELECT h.hour_start
		FROM generate_series(
			$2::timestamptz,
			$3::timestamptz - interval '1 hour',
			interval '1 hour'
		) AS h(hour_start)
		CROSS JOIN LATERAL (
			SELECT h.hour_start AT TIME ZONE 'Europe/Moscow' AS local_start
		) AS m
		JOIN pvz AS p ON p.code = $1
		JOIN pvz_schedule  AS s
			ON s.pvz_code = p.code
			AND s.day_of_week = EXTRACT(ISODOW FROM m.local_start)
		WHERE p.opened_on <= m.local_start::date
			AND ($4::text = '' OR p.region_code = $4)
			AND (p.closed_on IS NULL OR m.local_start::date < p.closed_on)
			AND NOT s.is_day_off
			AND m.local_start < m.local_start::date+s.close_time
			AND m.local_start + interval '1 hour' > m.local_start::date + s.open_time
		ORDER BY h.hour_start
	`

	rows, err := r.pool.Query(ctx, query, pvzCode, from, to, regionCode)
	if err != nil {
		return nil, fmt.Errorf("query PVZ working hours: %w", err)
	}

	hours, err := pgx.CollectRows(rows, pgx.RowTo[time.Time])
	if err != nil {
		return nil, fmt.Errorf("read PVZ working hours: %w", err)
	}

	return hours, nil
}
