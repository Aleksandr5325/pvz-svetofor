package network

import (
	"context"
	"errors"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// ErrSettingsForbidden означает, что пользователь не может изменять настройки сети.
var ErrSettingsForbidden = errors.New("only an active admin can change network settings")

// ErrInvalidRadius означает, что радиус зоны должен быть положительным.
var ErrInvalidRadius = errors.New("radius_meters must be positive")

// Service читает настройки сети и проверяет изменения.
type Service struct {
	repository *Repository
}

// NewService создаёт сервис настроек сети.
func NewService(repository *Repository) *Service {
	return &Service{repository: repository}
}

// GetSettings возвращает настройки сети для карты и анализа.
func (s *Service) GetSettings(ctx context.Context) (Settings, error) {
	return s.repository.GetSettings(ctx)
}

// UpdateRadius проверяет права пользователя и сохраняет новый радиус зоны.
func (s *Service) UpdateRadius(ctx context.Context, user auth.User, radiusMeters int32) (Settings, error) {
	if !user.IsActive || user.Role != "admin" {
		return Settings{}, ErrSettingsForbidden
	}
	if radiusMeters <= 0 {
		return Settings{}, ErrInvalidRadius
	}

	return s.repository.UpdateRadius(ctx, int(radiusMeters))
}
