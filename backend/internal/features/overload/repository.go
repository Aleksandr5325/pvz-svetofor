package overload

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository сохраняет и читает меры по перегрузке из PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий мер по перегрузке.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// Create сохраняет меру и возвращает её со временем записи из БД.
func (r *Repository) Create(ctx context.Context, action Action) (Action, error) {
	const query = `
		INSERT INTO overload_actions (pvz_code, hour_start, measure, planned_by_user_id)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (pvz_code, hour_start) DO NOTHING
		RETURNING planned_at
	`

	err := r.pool.QueryRow(ctx, query,
		action.PVZCode, action.HourStart, action.Measure, action.PlannedByUserID,
	).Scan(&action.PlannedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Action{}, ErrActionAlreadyPlanned
	}
	if err != nil {
		return Action{}, fmt.Errorf("create overload action: %w", err)
	}

	return action, nil
}

// FindByHour возвращает меру по ПВЗ и часу и признак её наличия.
func (r *Repository) FindByHour(
	ctx context.Context, pvzCode string, hourStart time.Time,
) (Action, bool, error) {
	const query = `
		SELECT pvz_code, hour_start, measure, planned_by_user_id, planned_at
		FROM overload_actions
		WHERE pvz_code = $1 AND hour_start = $2
	`

	var action Action
	err := r.pool.QueryRow(ctx, query, pvzCode, hourStart).Scan(
		&action.PVZCode, &action.HourStart, &action.Measure, &action.PlannedByUserID, &action.PlannedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return Action{}, false, nil
	}
	if err != nil {
		return Action{}, false, fmt.Errorf("find overload action: %w", err)
	}

	return action, true, nil
}
