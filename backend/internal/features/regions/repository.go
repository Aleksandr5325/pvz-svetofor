// Package regions реализует серверный справочник регионов.
package regions

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// timezone — часовой пояс всех регионов проекта.
const timezone = "Europe/Moscow"

// ErrRegionExists означает, что код региона уже занят.
var ErrRegionExists = errors.New("region code already exists")

// Region описывает строку справочника в ответе API.
type Region struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Timezone string `json:"timezone"`
}

// Repository читает и сохраняет регионы в PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий регионов.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// List возвращает регионы в порядке их кодов.
func (r *Repository) List(ctx context.Context) ([]Region, error) {
	const query = `
		SELECT code, name, $1::text
		FROM regions
		ORDER BY code
	`
	rows, err := r.pool.Query(ctx, query, timezone)
	if err != nil {
		return nil, fmt.Errorf("query regions: %w", err)
	}

	items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Region])
	if err != nil {
		return nil, fmt.Errorf("read regions: %w", err)
	}
	return items, nil
}

// Create добавляет регион и сообщает о конфликте кода.
func (r *Repository) Create(ctx context.Context, item Region) (Region, error) {
	const query = `
		INSERT INTO regions (code, name)
		VALUES ($1, $2)
		ON CONFLICT (code) DO NOTHING
		RETURNING code, name, $3::text
	`

	var created Region
	err := r.pool.QueryRow(ctx, query, item.ID, item.Name, timezone).
		Scan(&created.ID, &created.Name, &created.Timezone)
	if errors.Is(err, pgx.ErrNoRows) {
		return Region{}, ErrRegionExists
	}
	if err != nil {
		return Region{}, fmt.Errorf("create region: %w", err)
	}
	return created, nil
}

func (r *Repository) Update(ctx context.Context, item Region) (Region, error) {
	err := r.pool.QueryRow(ctx,
		"UPDATE regions SET name=$2 WHERE code=$1 RETURNING code, name, $3::text",
		item.ID, item.Name, timezone).Scan(&item.ID, &item.Name, &item.Timezone)
	return item, err
}
