package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository читает учётные записи из PostgreSQL
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий учётных записей
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// FindByEmail ищет пользователя и сообщает, найдена ли учётная запись.
func (r *Repository) FindByEmail(ctx context.Context, email string) (User, bool, error) {
	const query = `
		SELECT id, full_name, email, role, pvz_code, region_code, is_active, password_hash
		FROM users
		WHERE email = $1
	`

	email = strings.ToLower(strings.TrimSpace(email))

	var user User
	err := r.pool.QueryRow(ctx, query, email).Scan(
		&user.ID, &user.FullName, &user.Email, &user.Role,
		&user.PVZCode, &user.RegionCode, &user.IsActive, &user.passwordHash,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, false, nil
	}
	if err != nil {
		return User{}, false, fmt.Errorf("find user by email: %w", err)
	}

	return user, true, nil
}

// CreateSession сохраняет хэш токена и срок действия сессии.
func (r *Repository) CreateSession(
	ctx context.Context, userID int64, tokenHash []byte, expiresAt time.Time,
) error {
	const query = `
		INSERT INTO sessions (user_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
	`

	if _, err := r.pool.Exec(ctx, query, userID, tokenHash, expiresAt); err != nil {
		return fmt.Errorf("create session: %w", err)
	}

	return nil
}

// FindBySessionHash ищет активного пользователя с действующей сессией.
func (r *Repository) FindBySessionHash(
	ctx context.Context, tokenHash []byte,
) (User, bool, error) {
	const query = `
		SELECT u.id, u.full_name, u.email, u.role, u.pvz_code, u.region_code, u.is_active
		FROM sessions AS s
		JOIN users AS u ON u.id = s.user_id
		WHERE s.token_hash = $1
			AND s.expires_at > now()
			AND u.is_active
	`

	var user User
	err := r.pool.QueryRow(ctx, query, tokenHash).Scan(
		&user.ID, &user.FullName, &user.Email, &user.Role,
		&user.PVZCode, &user.RegionCode, &user.IsActive,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, false, nil
	}
	if err != nil {
		return User{}, false, fmt.Errorf("find user by session: %w", err)
	}

	return user, true, nil
}

// DeleteSession удаляет сессию по хэшу токена.
func (r *Repository) DeleteSession(ctx context.Context, tokenHash []byte) error {
	const query = `DELETE FROM sessions WHERE token_hash = $1`

	if _, err := r.pool.Exec(ctx, query, tokenHash); err != nil {
		return fmt.Errorf("delete session: %w", err)
	}

	return nil
}

// PVZInRegion проверяет, принадлежит ли ПВЗ указанному региону.
func (r *Repository) PVZInRegion(
	ctx context.Context, pvzCode, regionCode string,
) (bool, error) {
	const query = `
		SELECT EXISTS (
			SELECT 1 FROM pvz
			WHERE code = $1 AND region_code = $2
		)
	`

	var belongs bool
	if err := r.pool.QueryRow(ctx, query, pvzCode, regionCode).Scan(&belongs); err != nil {
		return false, fmt.Errorf("check PVZ region: %w", err)
	}

	return belongs, nil
}

// listPVZCodes возвращает коды ПВЗ по заданным ограничениям.
func (r *Repository) listPVZCodes(
	ctx context.Context, pvzCode string, regionCode string,
) ([]string, error) {
	const query = `
		SELECT code
		FROM pvz
		WHERE ($1::text = '' OR code = $1)
			AND ($2::text = '' OR region_code = $2)
		ORDER BY code
	`

	rows, err := r.pool.Query(ctx, query, pvzCode, regionCode)
	if err != nil {
		return nil, fmt.Errorf("query PVZ codes: %w", err)
	}

	codes, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, fmt.Errorf("read PVZ codes: %w", err)
	}

	return codes, nil
}
