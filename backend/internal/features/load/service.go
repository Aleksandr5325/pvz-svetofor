package load

import (
	"context"
	"time"
)

// HourLoad содержит результат расчёта загрузки ПВЗ за один час.
type HourLoad struct {
	HourStart   time.Time
	Operations  int64
	OpsPerHour  *int
	LoadPercent *float64
}

// Service рассчитывает загрузку ПВЗ по операциям и истории мощности.
type Service struct {
	repository *Repository
}

// NewService создаёт сервис расчёта загрузки.
func NewService(repository *Repository) *Service {
	return &Service{repository: repository}
}

// CalculateHour рассчитывает загрузку за час, начинающийся в hourStart.
func (s *Service) CalculateHour(
	ctx context.Context, pvzCode string, hourStart time.Time, operationType string,
) (HourLoad, error) {
	count, err := s.repository.CountOperations(ctx, pvzCode, hourStart, hourStart.Add(time.Hour), operationType)
	if err != nil {
		return HourLoad{}, err
	}

	capacity, found, err := s.repository.CapacityAt(ctx, pvzCode, hourStart)
	if err != nil {
		return HourLoad{}, err
	}

	result := HourLoad{HourStart: hourStart, Operations: count}
	if found {
		percent := 100 * float64(count) / float64(capacity)
		result.OpsPerHour = &capacity
		result.LoadPercent = &percent
	}

	return result, nil
}

// CalculatePeriod рассчитывает загрузку за рабочие часы ПВЗ в периоде [from, to).
// Обе границы должны приходиться на начало часа по московскому времени.
func (s *Service) CalculatePeriod(
	ctx context.Context, pvzCode string, from, to time.Time, operationType string, regionCode string,
) ([]HourLoad, error) {
	hours, err := s.repository.WorkingHours(ctx, pvzCode, from, to, regionCode)
	if err != nil {
		return nil, err
	}

	results := make([]HourLoad, 0, len(hours))
	for _, hour := range hours {
		result, err := s.CalculateHour(ctx, pvzCode, hour, operationType)
		if err != nil {
			return nil, err
		}

		results = append(results, result)
	}

	return results, nil
}
