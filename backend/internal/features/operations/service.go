package operations

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// ErrManualOperationForbidden означает, что сотрудник не может вносить операции.
var ErrManualOperationForbidden = errors.New("manual operation is forbidden")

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
	return s.repository.ingestLiveOperation(ctx, event)
}

// ingestOperation проверяет и сохраняет операцию через пул или транзакцию.
func ingestOperation(ctx context.Context, queries operationQueries, event Event) (IngestResult, error) {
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

	exists, err := operationExists(ctx, queries, event.ID)
	if err != nil {
		return IngestResult{}, err
	}
	if exists {
		result.Status = "duplicate"
		result.Reason = "operation already exists"
		return result, nil
	}

	pointExists, open, err := pvzAvailabilityAt(ctx, queries, event.PVZCode, event.OccurredAt)
	if err != nil {
		return IngestResult{}, err
	}
	if !pointExists {
		result.Reason = "PVZ not found"
		return result, nil
	}
	if !open {
		result.Reason = "PVZ is closed at given timestamp"
		return result, nil
	}

	inserted, err := insertOperation(ctx, queries, event)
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

// csvOperationResult связывает результат приёма с номером строки CSV.
type csvOperationResult struct {
	line   int
	result IngestResult
}

// ingestCSVRows обрабатывает разобранные строки CSV по порядку.
func ingestCSVRows(ctx context.Context, queries operationQueries, rows []csvOperationRow, userID int64) ([]csvOperationResult, error) {
	results := make([]csvOperationResult, 0, len(rows))

	for _, row := range rows {
		result := IngestResult{Status: "rejected"}

		if row.err != nil {
			result.Reason = row.err.Error()
		} else {
			event := row.event
			event.CreatedByUserID = &userID

			var err error
			result, err = ingestOperation(ctx, queries, event)
			if err != nil {
				return results, fmt.Errorf("ingest CSV line %d: %w", row.line, err)
			}
		}

		results = append(results, csvOperationResult{
			line:   row.line,
			result: result,
		})
	}

	return results, nil
}

// IngestManual регистрирует операцию в ПВЗ, закреплённом за оператором.
func (s *Service) IngestManual(
	ctx context.Context, user auth.User, operationID, operationType string,
) (IngestResult, error) {
	if !user.IsActive || user.Role != "operator" || user.PVZCode == nil || *user.PVZCode == "" {
		return IngestResult{}, ErrManualOperationForbidden
	}

	return s.Ingest(ctx, Event{
		ID:              operationID,
		PVZCode:         *user.PVZCode,
		OccurredAt:      time.Now(),
		Type:            operationType,
		Source:          "operator",
		CreatedByUserID: &user.ID,
	})
}

// ImportCSV сохраняет операции из CSV и итоги импорта.
func (s *Service) ImportCSV(
	ctx context.Context, rows []csvOperationRow, userID int64, fileHash []byte,
) ([]csvOperationResult, error) {
	return s.repository.ImportCSV(ctx, rows, userID, fileHash)
}

// ListForSync читает новые и изменённые операции для 1С.
func (s *Service) ListForSync(ctx context.Context, updatedSince time.Time, pvzCode string) ([]SyncEvent, error) {
	return s.repository.ListForSync(ctx, updatedSince, pvzCode)
}
