package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"time"

	"golang.org/x/crypto/bcrypt"
)

// ErrInvalidCredentials означает, что по этим данным войти нельзя.
var ErrInvalidCredentials = errors.New("invalid email or password")

// ErrInvalidSession означает, что действующая сессия не найдена.
var ErrInvalidSession = errors.New("invalid or expired session")

// ErrPVZAccessDenied означает, что сотруднику недоступны данные ПВЗ.
var ErrPVZAccessDenied = errors.New("PVZ access denied")

// Service проверяет учётные данные сотрудника.
type Service struct {
	repository *Repository
}

// NewService создаёт сервис входа.
func NewService(repository *Repository) *Service {
	return &Service{repository: repository}
}

// Authenticate возвращает активного пользователя при верном пароле.
func (s *Service) Authenticate(ctx context.Context, email, password string) (User, error) {
	if len(password) == 0 || len(password) > 72 {
		return User{}, ErrInvalidCredentials
	}

	user, found, err := s.repository.FindByEmail(ctx, email)
	if err != nil {
		return User{}, err
	}
	if !found || !user.IsActive {
		return User{}, ErrInvalidCredentials
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.passwordHash), []byte(password))
	if errors.Is(err, bcrypt.ErrMismatchedHashAndPassword) {
		return User{}, ErrInvalidCredentials
	}
	if err != nil {
		return User{}, fmt.Errorf("verify password hash: %w", err)
	}

	return user, nil
}

// Login проверяет учётные данные и возвращает токен новой сессии.
func (s *Service) Login(
	ctx context.Context, email, password string,
) (token string, expiresAt time.Time, err error) {
	user, err := s.Authenticate(ctx, email, password)
	if err != nil {
		return "", time.Time{}, err
	}

	var randomBytes [32]byte
	rand.Read(randomBytes[:])

	token = base64.RawURLEncoding.EncodeToString(randomBytes[:])
	tokenHash := sha256.Sum256([]byte(token))
	expiresAt = time.Now().Add(24 * time.Hour)

	if err := s.repository.CreateSession(ctx, user.ID, tokenHash[:], expiresAt); err != nil {
		return "", time.Time{}, err
	}

	return token, expiresAt, nil
}

// UserFromSession возвращает пользователя по токену действующей сессии.
func (s *Service) UserFromSession(ctx context.Context, token string) (User, error) {
	if token == "" {
		return User{}, ErrInvalidSession
	}

	tokenHash := sha256.Sum256([]byte(token))
	user, found, err := s.repository.FindBySessionHash(ctx, tokenHash[:])
	if err != nil {
		return User{}, err
	}
	if !found {
		return User{}, ErrInvalidSession
	}

	return user, nil
}

// Logout завершает сессию по её токену.
func (s *Service) Logout(ctx context.Context, token string) error {
	if token == "" {
		return nil
	}

	tokenHash := sha256.Sum256([]byte(token))
	return s.repository.DeleteSession(ctx, tokenHash[:])
}

// CanViewPVZ проверяет, может ли сотрудник смотреть данные указанного ПВЗ.
func (s *Service) CanViewPVZ(ctx context.Context, user User, pvzCode string) (bool, error) {
	if !user.IsActive || pvzCode == "" {
		return false, nil
	}

	switch user.Role {
	case "operator":
		return user.PVZCode != nil && *user.PVZCode == pvzCode, nil
	case "supervisor":
		if user.RegionCode == nil {
			return false, nil
		}
		return s.repository.PVZInRegion(ctx, pvzCode, *user.RegionCode)
	case "analyst":
		return true, nil
	default:
		return false, nil
	}
}

// VisiblePVZCodes возвращает коды ПВЗ, доступных сотруднику в выбранном регионе.
func (s *Service) VisiblePVZCodes(
	ctx context.Context, user User, regionCode string,
) ([]string, error) {
	if !user.IsActive {
		return nil, ErrPVZAccessDenied
	}

	var pvzCode string
	switch user.Role {
	case "operator":
		if user.PVZCode == nil || *user.PVZCode == "" {
			return nil, ErrPVZAccessDenied
		}
		pvzCode = *user.PVZCode
	case "supervisor":
		if user.RegionCode == nil || *user.RegionCode == "" {
			return nil, ErrPVZAccessDenied
		}
		if regionCode != "" && regionCode != *user.RegionCode {
			return nil, nil
		}
		regionCode = *user.RegionCode
	case "analyst":
		// Аналитик может выбрать любой регион.

	default:
		return nil, ErrPVZAccessDenied
	}

	return s.repository.listPVZCodes(ctx, pvzCode, regionCode)
}
