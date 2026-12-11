package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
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

// ErrInvalidInvitation означает, что по коду нельзя создать учётную запись.
var ErrInvalidInvitation = errors.New("invalid or unusable invitation")

// Invitation описывает будущую учётную запись и срок действия приглашения.
type Invitation struct {
	Email      string
	Role       string
	PVZCode    *string
	RegionCode *string
	ExpiresAt  time.Time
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

// CreateInvitation сохраняет приглашение и ставит письмо в очередь при наличии шифротекста.
func (r *Repository) CreateInvitation(
	ctx context.Context,
	invitation Invitation,
	tokenHash []byte,
	createdByUserID int64,
	encryptedToken []byte,
) (int64, error) {
	const query = `
		WITH new_invitation AS (
			INSERT INTO user_invitations (
				token_hash, email, role, pvz_code, region_code, created_by_user_id, expires_at
			)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			RETURNING id, email
		), queued_email AS (
			INSERT INTO email_jobs (invitation_id, recipient_email, kind, invitation_token_ciphertext)
			SELECT id, email, 'invitation', $8
			FROM new_invitation
			WHERE $8::bytea IS NOT NULL
		)
		SELECT id FROM new_invitation
	`

	var id int64
	err := r.pool.QueryRow(ctx, query,
		tokenHash, invitation.Email, invitation.Role, invitation.PVZCode,
		invitation.RegionCode, createdByUserID, invitation.ExpiresAt, encryptedToken,
	).Scan(&id)
	if err != nil {
		var dbErr *pgconn.PgError
		if errors.As(err, &dbErr) && dbErr.Code == "23503" &&
			(dbErr.ConstraintName == "user_invitations_pvz_code_fkey" ||
				dbErr.ConstraintName == "user_invitations_region_code_fkey") {
			return 0, ErrInvalidInvitationDetails
		}
		return 0, fmt.Errorf("create invitation: %w", err)
	}

	return id, nil
}

// AcceptInvitation создаёт учётную запись и погашает приглашение одним запросом.
func (r *Repository) AcceptInvitation(
	ctx context.Context, tokenHash []byte, fullName, passwordHash string,
) (int64, error) {
	const query = `
		WITH active_invitation AS (
			SELECT id, email, role, pvz_code, region_code
			FROM user_invitations
			WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
			FOR UPDATE
		), new_user AS (
			INSERT INTO users (full_name, email, password_hash, role, pvz_code, region_code)
			SELECT $2, email, $3, role, pvz_code, region_code
			FROM active_invitation
			ON CONFLICT (email) DO NOTHING
			RETURNING id
		)
		UPDATE user_invitations AS i
		SET used_at = now(), used_by_user_id = u.id
		FROM active_invitation AS a
		CROSS JOIN new_user AS u
		WHERE i.id = a.id
		RETURNING u.id
	`

	var userID int64
	err := r.pool.QueryRow(ctx, query, tokenHash, fullName, passwordHash).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrInvalidInvitation
	}
	if err != nil {
		return 0, fmt.Errorf("accept invitation: %w", err)
	}

	return userID, nil
}

// isInvitationActive проверяет, можно ли ещё использовать приглашение.
func (r *Repository) isInvitationActive(ctx context.Context, tokenHash []byte) (bool, error) {
	const query = `
		SELECT EXISTS (
			SELECT 1
			FROM user_invitations
			WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
		)
	`

	var active bool
	if err := r.pool.QueryRow(ctx, query, tokenHash).Scan(&active); err != nil {
		return false, fmt.Errorf("check invitation: %w", err)
	}
	return active, nil
}
