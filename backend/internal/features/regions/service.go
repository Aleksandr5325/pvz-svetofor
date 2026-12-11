package regions

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// ErrForbidden означает отсутствие прав на администрирование справочника.
var ErrForbidden = errors.New("only an active admin can access this directory")

// ErrInvalidRegion означает, что данные региона не подходят для сохранения.
var ErrInvalidRegion = errors.New("expected id matching [a-z0-9_-]{2,50}, name of 1–100 characters and timezone Europe/Moscow")

// regionCodePattern соответствует ограничению кода в таблице regions.
var regionCodePattern = regexp.MustCompile(`^[a-z0-9_-]{2,50}$`)

// Service проверяет права доступа и данные региона.
type Service struct {
	repository *Repository
}

// NewService создаёт сервис регионов.
func NewService(repository *Repository) *Service {
	return &Service{repository: repository}
}

// List возвращает справочник для серверной админки.
func (s *Service) List(ctx context.Context, user auth.User) ([]Region, error) {
	if !user.IsActive || user.Role != "admin" {
		return nil, ErrForbidden
	}
	return s.repository.List(ctx)
}

// Create проверяет данные и сохраняет новый регион.
func (s *Service) Create(ctx context.Context, user auth.User, item Region) (Region, error) {
	if !user.IsActive || user.Role != "admin" {
		return Region{}, ErrForbidden
	}

	item.ID = strings.TrimSpace(item.ID)
	item.Name = strings.TrimSpace(item.Name)
	if !regionCodePattern.MatchString(item.ID) || item.Name == "" ||
		utf8.RuneCountInString(item.Name) > 100 || item.Timezone != timezone {
		return Region{}, ErrInvalidRegion
	}
	return s.repository.Create(ctx, item)
}
