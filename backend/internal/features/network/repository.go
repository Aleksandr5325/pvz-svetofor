// Package network хранит настройки зон обслуживания ПВЗ.
package network

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Settings содержит параметры зон обслуживания.
type Settings struct {
	RadiusMeters int
}

// Repository читает и сохраняет настройки сети в PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий настроек сети.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// GetSettings возвращает текущие настройки сети.
func (r *Repository) GetSettings(ctx context.Context) (Settings, error) {
	const query = `
		SELECT radius_meters
		FROM network_settings
		WHERE id = 1
	`

	var settings Settings
	if err := r.pool.QueryRow(ctx, query).Scan(&settings.RadiusMeters); err != nil {
		return Settings{}, fmt.Errorf("read network settings: %w", err)
	}

	return settings, nil
}

// UpdateRadius сохраняет новый радиус и возвращает настройки после изменения.
func (r *Repository) UpdateRadius(ctx context.Context, radiusMeters int) (Settings, error) {
	const query = `
		UPDATE network_settings
		SET radius_meters = $1
		WHERE id = 1
		RETURNING radius_meters
	`

	var settings Settings
	if err := r.pool.QueryRow(ctx, query, radiusMeters).Scan(&settings.RadiusMeters); err != nil {
		return Settings{}, fmt.Errorf("update network radius: %w", err)
	}

	return settings, nil
}
