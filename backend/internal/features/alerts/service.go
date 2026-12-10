package alerts

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/load"
)

// Service создаёт оповещения по рассчитанной загрузке.
type Service struct {
	repository  *Repository
	loadService *load.Service
	location    *time.Location
}

// NewService создаёт сервис оповещений о загрузке.
func NewService(repository *Repository, loadService *load.Service, location *time.Location) *Service {
	return &Service{
		repository:  repository,
		loadService: loadService,
		location:    location,
	}
}

// CheckHour сохраняет оповещения для порогов, достигнутых в выбранном часу.
func (s *Service) CheckHour(ctx context.Context, pvzCode string, at time.Time) error {
	local := at.In(s.location)
	hourStart := time.Date(local.Year(), local.Month(), local.Day(), local.Hour(), 0, 0, 0, s.location)

	hours, err := s.loadService.CalculatePeriod(
		ctx, pvzCode, hourStart, hourStart.Add(time.Hour), "", "",
	)
	if err != nil {
		return fmt.Errorf("calculate load for alert: %w", err)
	}
	if len(hours) == 0 || hours[0].LoadPercent == nil {
		return nil
	}

	percent := *hours[0].LoadPercent
	for _, threshold := range []int16{90, 100} {
		if percent < float64(threshold) {
			continue
		}
		if _, _, err := s.repository.Create(ctx, pvzCode, hourStart, threshold); err != nil {
			return err
		}
	}

	return nil
}

// ErrInvalidAcknowledgement означает, что ID или комментарий некорректны.
var ErrInvalidAcknowledgement = errors.New("invalid alert acknowledgement")

// ErrAlertNotFound означает, что оповещение недоступно в регионе сотрудника.
var ErrAlertNotFound = errors.New("load alert not found")

// List возвращает журнал оповещений для региона текущего супервайзера.
func (s *Service) List(ctx context.Context, user auth.User) ([]Alert, error) {
	regionCode, err := supervisorRegion(user)
	if err != nil {
		return nil, err
	}
	return s.repository.ListByRegion(ctx, regionCode)
}

// Acknowledge сохраняет отметку супервайзера для оповещения своего региона.
func (s *Service) Acknowledge(
	ctx context.Context, user auth.User, id int64, comment string,
) (Alert, error) {
	regionCode, err := supervisorRegion(user)
	if err != nil {
		return Alert{}, err
	}
	if id <= 0 {
		return Alert{}, fmt.Errorf("%w: id must be positive", ErrInvalidAcknowledgement)
	}

	comment = strings.TrimSpace(comment)
	length := utf8.RuneCountInString(comment)
	if length == 0 || length > 500 || !utf8.ValidString(comment) || strings.ContainsRune(comment, 0) {
		return Alert{}, fmt.Errorf("%w: comment must contain 1 to 500 valid text characters", ErrInvalidAcknowledgement)
	}

	item, found, err := s.repository.Acknowledge(ctx, id, regionCode, user.ID, comment)
	if err != nil {
		return Alert{}, err
	}
	if !found {
		return Alert{}, ErrAlertNotFound
	}
	return item, nil
}

// supervisorRegion возвращает регион активного супервайзера.
func supervisorRegion(user auth.User) (string, error) {
	if !user.IsActive || user.Role != "supervisor" || user.RegionCode == nil || *user.RegionCode == "" {
		return "", auth.ErrPVZAccessDenied
	}
	return *user.RegionCode, nil
}
