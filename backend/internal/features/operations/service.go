package operations

import (
	"context"
	"strings"
)

// IngestResult описывает результат приёма одной операции.
type IngestResult struct {
	OperationID string
	Status      string
	Reason      string
}

// Service проверяет и сохраняет операции ПВЗ.
type Service struct {
	repository *Repository
}

// NewService создаёт сервис приёма операций.
func NewService(repository *Repository) *Service {
	return &Service{repository: repository}
}

// Ingest проверяет одну операцию и возвращает результат её приёма.
func (s *Service) Ingest(ctx context.Context, event Event) (IngestResult, error) {
	result := IngestResult{OperationID: event.ID, Status: "rejected"}

	if strings.TrimSpace(event.ID) == "" || strings.TrimSpace(event.PVZCode) == "" || event.OccurredAt.IsZero() {
		result.Reason = "op_id, pvz_id and ts are required"
		return result, nil
	}

	switch event.Type {
	case "in", "out", "return":
	default:
		result.Reason = "invalid operation type"
		return result, nil
	}

	exists, err := s.repository.ExistsByID(ctx, event.ID)
	if err != nil {
		return IngestResult{}, err
	}
	if exists {
		result.Status = "duplicate"
		result.Reason = "operation already exists"
		return result, nil
	}

	open, err := s.repository.IsOpenAt(ctx, event.PVZCode, event.OccurredAt)
	if err != nil {
		return IngestResult{}, err
	}
	if !open {
		result.Reason = "PVZ is closed at given timestamp"
		return result, nil
	}

	inserted, err := s.repository.Insert(ctx, event)
	if err != nil {
		return IngestResult{}, err
	}
	if !inserted {
		result.Status = "duplicate"
		result.Reason = "operation already exists"
		return result, nil
	}

	result.Status = "accepted"
	return result, nil
}

// IngestBatch обрабатывает события по порядку и возвращает результат каждого.
func (s *Service) IngestBatch(ctx context.Context, events []Event) ([]IngestResult, error) {
	results := make([]IngestResult, 0, len(events))

	for _, event := range events {
		result, err := s.Ingest(ctx, event)
		if err != nil {
			return nil, err
		}
		results = append(results, result)
	}

	return results, nil
}
