package pvz

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/load"
)

// PointStatus содержит справочные данные ПВЗ и загрузку текущего часа.
type PointStatus struct {
	Point
	IsActive    bool
	IsOpen      bool
	Operations  *int64
	Capacity    *int
	LoadPercent *float64
}

// Service собирает список точек с учётом прав доступа и загрузки.
type Service struct {
	repository  *Repository
	authService *auth.Service
	loadService *load.Service
	location    *time.Location
}

// NewService создаёт сервис списка ПВЗ.
func NewService(repository *Repository, authService *auth.Service, loadService *load.Service, location *time.Location) *Service {
	return &Service{repository: repository, authService: authService, loadService: loadService, location: location}
}

// List возвращает доступные точки и состояние рабочего часа, в который попадает at.
func (s *Service) List(ctx context.Context, user auth.User, regionCode string, at time.Time) ([]PointStatus, error) {
	points, err := s.visiblePoints(ctx, user, regionCode)
	if err != nil {
		return nil, err
	}

	local := at.In(s.location)
	year, month, day := local.Date()
	hourStart := time.Date(year, month, day, local.Hour(), 0, 0, 0, s.location)
	hourEnd := hourStart.Add(time.Hour)
	date := time.Date(year, month, day, 0, 0, 0, 0, time.UTC)

	result := make([]PointStatus, 0, len(points))
	for _, point := range points {
		isActive := !date.Before(point.OpenedOn) && (point.ClosedOn == nil || date.Before(*point.ClosedOn))
		item := PointStatus{Point: point, IsActive: isActive}

		if isActive {
			hours, err := s.loadService.CalculatePeriod(ctx, point.Code, hourStart, hourEnd, "", point.RegionCode)
			if err != nil {
				return nil, fmt.Errorf("calculate current load for PVZ %s: %w", point.Code, err)
			}
			if len(hours) > 0 {
				hour := hours[0]
				item.IsOpen = true
				item.Operations = &hour.Operations
				item.Capacity = hour.OpsPerHour
				item.LoadPercent = hour.LoadPercent
			}
		}

		result = append(result, item)
	}
	return result, nil
}

// ErrInvalidCoordinates означает, что координаты неполные или выходят за допустимые границы.
var ErrInvalidCoordinates = errors.New("coordinates must contain longitude [-180, 180] and latitude [-90, 90]")

// ErrInvalidPoint означает, что параметры нового ПВЗ не прошли проверку.
var ErrInvalidPoint = errors.New("valid id, name, address and region_id are required")

// pointCodePattern соответствует ограничению кода в таблице pvz.
var pointCodePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{2,50}$`)

// visiblePoints выбирает ПВЗ в области доступа пользователя.
func (s *Service) visiblePoints(ctx context.Context, user auth.User, regionCode string) ([]Point, error) {
	if user.IsActive && user.Role == "admin" {
		return s.repository.ListByRegion(ctx, regionCode)
	}

	codes, err := s.authService.VisiblePVZCodes(ctx, user, regionCode)
	if err != nil {
		return nil, err
	}
	return s.repository.ListByCodes(ctx, codes)
}

// Create добавляет пункт выдачи в справочник от имени администратора.
func (s *Service) Create(ctx context.Context, user auth.User, point Point, isActive bool, at time.Time) (PointStatus, error) {
	if !user.IsActive || user.Role != "admin" {
		return PointStatus{}, auth.ErrPVZAccessDenied
	}

	point.Code = strings.TrimSpace(point.Code)
	point.Name = strings.TrimSpace(point.Name)
	point.Address = strings.TrimSpace(point.Address)
	point.RegionCode = strings.TrimSpace(point.RegionCode)
	if !pointCodePattern.MatchString(point.Code) || point.Name == "" || point.Address == "" || point.RegionCode == "" {
		return PointStatus{}, ErrInvalidPoint
	}
	if !validCoordinates(point.Longitude, point.Latitude) {
		return PointStatus{}, ErrInvalidCoordinates
	}

	year, month, day := at.In(s.location).Date()
	point.OpenedOn = time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
	point.ClosedOn = nil
	if !isActive {
		point.ClosedOn = &point.OpenedOn
	}

	created, err := s.repository.Create(ctx, point)
	if err != nil {
		return PointStatus{}, err
	}
	return PointStatus{Point: created, IsActive: isActive}, nil
}

// UpdateCoordinates проверяет права администратора и сохраняет координаты ПВЗ.
func (s *Service) UpdateCoordinates(ctx context.Context, user auth.User, pvzCode string, longitude, latitude float64) error {
	if !user.IsActive || user.Role != "admin" {
		return auth.ErrPVZAccessDenied
	}
	if !validCoordinates(&longitude, &latitude) {
		return ErrInvalidCoordinates
	}

	return s.repository.UpdateCoordinates(ctx, pvzCode, longitude, latitude)
}

// validCoordinates проверяет допустимые границы широты и долготы или отсутствие пары.
func validCoordinates(longitude, latitude *float64) bool {
	if longitude == nil || latitude == nil {
		return longitude == nil && latitude == nil
	}
	return *longitude >= -180 && *longitude <= 180 && *latitude >= -90 && *latitude <= 90
}

// ErrInvalidSchedule означает некорректный день, повтор дня или неверный интервал.
var ErrInvalidSchedule = errors.New("expected unique days 1–7 and work intervals with opening before closing")

// GetSchedule проверяет доступ пользователя и читает расписание ПВЗ.
func (s *Service) GetSchedule(ctx context.Context, user auth.User, pvzCode string) (Schedule, error) {
	if err := s.requirePointAccess(ctx, user, pvzCode); err != nil {
		return Schedule{}, err
	}
	return s.repository.GetSchedule(ctx, pvzCode)
}

// SaveSchedule проверяет новое расписание и сохраняет его от имени администратора.
func (s *Service) SaveSchedule(ctx context.Context, user auth.User, pvzCode string, rules []ScheduleRule) (Schedule, error) {
	if !user.IsActive || user.Role != "admin" {
		return Schedule{}, auth.ErrPVZAccessDenied
	}

	week := make([]ScheduleRule, 7)
	var seen [7]bool
	for i := range week {
		week[i] = ScheduleRule{DayOfWeek: i + 1, IsDayOff: true}
	}

	for _, rule := range rules {
		day := rule.DayOfWeek
		if day < 1 || day > 7 || seen[day-1] {
			return Schedule{}, ErrInvalidSchedule
		}
		seen[day-1] = true
		if rule.IsDayOff {
			continue
		}

		openTime, err := time.Parse("15:04", rule.OpenTime)
		if err != nil {
			return Schedule{}, ErrInvalidSchedule
		}
		rule.OpenTime = openTime.Format("15:04")
		if rule.CloseTime != "24:00" {
			closeTime, err := time.Parse("15:04", rule.CloseTime)
			if err != nil || !openTime.Before(closeTime) {
				return Schedule{}, ErrInvalidSchedule
			}
			rule.CloseTime = closeTime.Format("15:04")
		}
		week[day-1] = rule
	}

	return s.repository.SaveSchedule(ctx, pvzCode, week)
}

// ErrInvalidCapacity означает, что не заданы дата или положительная мощность.
var ErrInvalidCapacity = errors.New("effective_from and positive ops_per_hour are required")

// requirePointAccess проверяет права на чтение данных ПВЗ.
func (s *Service) requirePointAccess(ctx context.Context, user auth.User, pvzCode string) error {
	if user.IsActive && user.Role == "admin" {
		return nil
	}

	allowed, err := s.authService.CanViewPVZ(ctx, user, pvzCode)
	if err != nil {
		return err
	}
	if !allowed {
		return auth.ErrPVZAccessDenied
	}
	return nil
}

// ListCapacity читает историю мощности доступного ПВЗ.
func (s *Service) ListCapacity(ctx context.Context, user auth.User, pvzCode string) ([]CapacityRecord, error) {
	if err := s.requirePointAccess(ctx, user, pvzCode); err != nil {
		return nil, err
	}
	return s.repository.ListCapacity(ctx, pvzCode)
}

// AddCapacity проверяет новое значение и сохраняет его от имени администратора.
func (s *Service) AddCapacity(ctx context.Context, user auth.User, record CapacityRecord) (CapacityRecord, error) {
	if !user.IsActive || user.Role != "admin" {
		return CapacityRecord{}, auth.ErrPVZAccessDenied
	}
	if record.EffectiveFrom.IsZero() || record.OpsPerHour <= 0 {
		return CapacityRecord{}, ErrInvalidCapacity
	}

	return s.repository.AddCapacity(ctx, record)
}
