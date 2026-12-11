package network

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/load"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/pvz"
)

// ErrSettingsForbidden означает, что пользователь не может изменять настройки сети.
var ErrSettingsForbidden = errors.New("only an active admin can change network settings")

// ErrInvalidRadius означает, что радиус зоны должен быть положительным.
var ErrInvalidRadius = errors.New("radius_meters must be positive")

// Service управляет настройками зон и анализирует сеть ПВЗ.
type Service struct {
	repository    *Repository
	pvzRepository *pvz.Repository
	loadService   *load.Service
}

// NewService создаёт сервис настроек и анализа сети.
func NewService(repository *Repository, pvzRepository *pvz.Repository, loadService *load.Service) *Service {
	return &Service{
		repository:    repository,
		pvzRepository: pvzRepository,
		loadService:   loadService,
	}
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

// ErrAnalysisForbidden означает, что анализ сети доступен только активному аналитику.
var ErrAnalysisForbidden = errors.New("only an active analyst can analyze the network")

// AnalysisResult содержит кандидатов и признак наличия данных для анализа.
type AnalysisResult struct {
	Candidates []Candidate `json:"candidates"`
	HasData    bool        `json:"has_data"`
}

// ErrInvalidAnalysisThresholds означает, что один из порогов вне диапазона 0–100%.
var ErrInvalidAnalysisThresholds = errors.New("analysis thresholds must be between 0 and 100")

// UpdateAnalysisThresholds проверяет права пользователя и сохраняет пороги анализа.
func (s *Service) UpdateAnalysisThresholds(ctx context.Context, user auth.User, lowLoadPercent, minOverlapPercent int) (Settings, error) {
	if !user.IsActive || user.Role != "admin" {
		return Settings{}, ErrSettingsForbidden
	}
	if lowLoadPercent < 0 || lowLoadPercent > 100 || minOverlapPercent < 0 || minOverlapPercent > 100 {
		return Settings{}, ErrInvalidAnalysisThresholds
	}

	return s.repository.UpdateAnalysisThresholds(ctx, lowLoadPercent, minOverlapPercent)
}

// Analyze подбирает кандидатов за период [from, to), заданный московскими датами.
func (s *Service) Analyze(ctx context.Context, user auth.User, from, to time.Time) (AnalysisResult, error) {
	if !user.IsActive || user.Role != "analyst" {
		return AnalysisResult{}, ErrAnalysisForbidden
	}

	settings, err := s.repository.GetSettings(ctx)
	if err != nil {
		return AnalysisResult{}, err
	}
	points, err := s.pvzRepository.ListByRegion(ctx, "")
	if err != nil {
		return AnalysisResult{}, err
	}

	lastDay := to.AddDate(0, 0, -1)
	day := time.Date(lastDay.Year(), lastDay.Month(), lastDay.Day(), 0, 0, 0, 0, time.UTC)
	input := make([]analysisPoint, 0, len(points))
	var hasData bool

	for _, point := range points {
		if point.Latitude == nil || point.Longitude == nil || day.Before(point.OpenedOn) ||
			(point.ClosedOn != nil && !day.Before(*point.ClosedOn)) {
			continue
		}

		hours, err := s.loadService.CalculatePeriod(ctx, point.Code, from, to, "", point.RegionCode)
		if err != nil {
			return AnalysisResult{}, fmt.Errorf("calculate load for PVZ %s: %w", point.Code, err)
		}

		loadPercent := averageLoadPercent(hours)
		hasData = hasData || loadPercent != nil
		input = append(input, analysisPoint{Point: point, LoadPercent: loadPercent})
	}

	lowLoadPercent := float64(settings.LowLoadPercent)
	minOverlap := float64(settings.MinOverlapPercent) / 100
	return AnalysisResult{
		Candidates: findCandidates(input, settings.RadiusMeters, lowLoadPercent, minOverlap),
		HasData:    hasData,
	}, nil
}

// averageLoadPercent возвращает среднюю загрузку, если она известна для всех рабочих часов.
func averageLoadPercent(hours []load.HourLoad) *float64 {
	if len(hours) == 0 {
		return nil
	}

	var sum float64
	for _, hour := range hours {
		if hour.LoadPercent == nil {
			return nil
		}
		sum += *hour.LoadPercent
	}

	average := sum / float64(len(hours))
	return &average
}
