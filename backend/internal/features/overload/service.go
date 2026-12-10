package overload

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

// ErrInvalidAction означает, что параметры меры не прошли проверку.
var ErrInvalidAction = errors.New("invalid overload action")

// ErrHourNotOverloaded означает, что для выбранного часа не подтверждена перегрузка.
var ErrHourNotOverloaded = errors.New("PVZ hour is not overloaded")

// Service проверяет доступ и нагрузку перед сохранением меры.
type Service struct {
	repository  *Repository
	authService *auth.Service
	loadService *load.Service
	location    *time.Location
}

// NewService создаёт сервис планирования мер.
func NewService(
	repository *Repository, authService *auth.Service, loadService *load.Service, location *time.Location,
) *Service {
	return &Service{
		repository:  repository,
		authService: authService,
		loadService: loadService,
		location:    location,
	}
}

// Plan сохраняет меру супервайзера для перегруженного часа ПВЗ его региона.
func (s *Service) Plan(
	ctx context.Context, user auth.User, pvzCode string, hourStart time.Time, measure string,
) (Action, error) {
	pvzCode, hourStart, err := s.checkHourAccess(ctx, user, pvzCode, hourStart)
	if err != nil {
		return Action{}, err
	}

	measure = strings.TrimSpace(measure)
	length := utf8.RuneCountInString(measure)
	if length == 0 || length > 500 || !utf8.ValidString(measure) || strings.ContainsRune(measure, 0) {
		return Action{}, fmt.Errorf("%w: measure must contain 1 to 500 valid text characters", ErrInvalidAction)
	}

	hours, err := s.loadService.CalculatePeriod(
		ctx, pvzCode, hourStart, hourStart.Add(time.Hour), "", *user.RegionCode,
	)
	if err != nil {
		return Action{}, err
	}
	if len(hours) == 0 || hours[0].LoadPercent == nil || *hours[0].LoadPercent <= 100 {
		return Action{}, ErrHourNotOverloaded
	}

	return s.repository.Create(ctx, Action{
		PVZCode:         pvzCode,
		HourStart:       hourStart,
		Measure:         measure,
		PlannedByUserID: user.ID,
	})
}

// FindByHour возвращает сохранённую меру для ПВЗ своего региона.
func (s *Service) FindByHour(
	ctx context.Context, user auth.User, pvzCode string, hourStart time.Time,
) (Action, bool, error) {
	pvzCode, hourStart, err := s.checkHourAccess(ctx, user, pvzCode, hourStart)
	if err != nil {
		return Action{}, false, err
	}

	action, found, err := s.repository.FindByHour(ctx, pvzCode, hourStart)
	if err != nil || !found {
		return Action{}, false, err
	}
	action.HourStart = hourStart
	return action, true, nil
}

// checkHourAccess проверяет права супервайзера и приводит начало часа к московскому времени.
func (s *Service) checkHourAccess(
	ctx context.Context, user auth.User, pvzCode string, hourStart time.Time,
) (string, time.Time, error) {
	if user.Role != "supervisor" || user.RegionCode == nil {
		return "", time.Time{}, auth.ErrPVZAccessDenied
	}

	pvzCode = strings.TrimSpace(pvzCode)
	if pvzCode == "" || hourStart.IsZero() {
		return "", time.Time{}, fmt.Errorf("%w: pvz_id and hour_start are required", ErrInvalidAction)
	}

	hourStart = hourStart.In(s.location)
	if hourStart.Minute() != 0 || hourStart.Second() != 0 || hourStart.Nanosecond() != 0 {
		return "", time.Time{}, fmt.Errorf("%w: hour_start must be the start of an hour", ErrInvalidAction)
	}

	allowed, err := s.authService.CanViewPVZ(ctx, user, pvzCode)
	if err != nil {
		return "", time.Time{}, err
	}
	if !allowed {
		return "", time.Time{}, auth.ErrPVZAccessDenied
	}

	return pvzCode, hourStart, nil
}
