package operations

import (
	"bytes"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// batchRequest описывает JSON-пакет от терминала.
type batchRequest struct {
	Events []eventRequest `json:"events"`
}

// eventRequest описывает одно событие из входного JSON.
type eventRequest struct {
	OperationID string    `json:"op_id"`
	PVZID       string    `json:"pvz_id"`
	Timestamp   time.Time `json:"ts"`
	Type        string    `json:"type"`
}

// toEvent преобразует запрос терминала в событие для сервиса.
func (r eventRequest) toEvent() Event {
	return Event{
		ID:         r.OperationID,
		PVZCode:    r.PVZID,
		OccurredAt: r.Timestamp,
		Type:       r.Type,
		Source:     "terminal",
	}
}

// eventResponse описывает результат приёма одного события в HTTP-ответе.
type eventResponse struct {
	OperationID string  `json:"op_id"`
	Status      string  `json:"status"`
	Reason      *string `json:"reason"`
}

// IngestBatchHandler принимает пакет событий терминала и возвращает результаты.
func IngestBatchHandler(service *Service, apiKey string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		providedKey := r.Header.Get("X-API-KEY")
		if apiKey == "" || subtle.ConstantTimeCompare([]byte(providedKey), []byte(apiKey)) != 1 {
			writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "invalid or missing API key")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		decoder := json.NewDecoder(r.Body)

		var request batchRequest
		if err := decoder.Decode(&request); err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
			return
		}

		var extra json.RawMessage
		if err := decoder.Decode(&extra); err != io.EOF {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		if len(request.Events) < 1 || len(request.Events) > 500 {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected 1 to 500 events")
			return
		}

		events := make([]Event, 0, len(request.Events))
		for _, event := range request.Events {
			events = append(events, event.toEvent())
		}

		results, err := service.IngestBatch(r.Context(), events)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to ingest operations")
			return
		}

		response := make([]eventResponse, 0, len(results))
		for _, result := range results {
			item := eventResponse{OperationID: result.OperationID, Status: result.Status}
			if result.Reason != "" {
				item.Reason = &result.Reason
			}
			response = append(response, item)
		}

		writeJSON(w, http.StatusOK, map[string][]eventResponse{"results": response})
	}
}

// manualRequest описывает данные операции с экрана оператора.
type manualRequest struct {
	OperationID string `json:"op_id"`
	Type        string `json:"type"`
}

// IngestManualHandler принимает одну операцию от вошедшего сотрудника.
func IngestManualHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writeError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request *manualRequest
		if err := decoder.Decode(&request); err != nil || request == nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		result, err := service.IngestManual(r.Context(), user, request.OperationID, request.Type)
		if errors.Is(err, ErrManualOperationForbidden) {
			writeError(w, http.StatusForbidden, "FORBIDDEN", "only operators can register operations")
			return
		}
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to register operation")
			return
		}

		response := eventResponse{OperationID: request.OperationID, Status: result.Status}
		if result.Reason != "" {
			response.Reason = &result.Reason
		}

		writeJSON(w, http.StatusOK, response)
	}
}

// csvOperationResponse описывает результат обработки одной строки CSV.
type csvOperationResponse struct {
	Line        int    `json:"line"`
	OperationID string `json:"op_id,omitempty"`
	Status      string `json:"status"`
	Reason      string `json:"reason,omitempty"`
}

// ImportCSVHandler принимает файл с операциями от администратора.
func ImportCSVHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		if user.Role != "admin" {
			writeError(w, http.StatusForbidden, "FORBIDDEN", "only administrators can import operations")
			return
		}

		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "text/csv" {
			writeError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected text/csv")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		body, err := io.ReadAll(r.Body)
		if err != nil {
			var limitErr *http.MaxBytesError
			if errors.As(err, &limitErr) {
				writeError(w, http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE", "CSV exceeds 1 MiB")
				return
			}
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "failed to read CSV body")
			return
		}

		rows, err := readOperationsCSV(bytes.NewReader(body))
		if err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			return
		}

		fileHash := sha256.Sum256(body)
		results, err := service.ImportCSV(r.Context(), rows, user.ID, fileHash[:])
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to import operations")
			return
		}

		response := make([]csvOperationResponse, 0, len(results))
		for _, row := range results {
			response = append(response, csvOperationResponse{
				Line:        row.line,
				OperationID: row.result.OperationID,
				Status:      row.result.Status,
				Reason:      row.result.Reason,
			})
		}
		writeJSON(w, http.StatusOK, map[string][]csvOperationResponse{"results": response})
	}
}

// writeError отправляет ошибку в формате OpenAPI.
func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{"code": code, "message": message})
}

// writeJSON отправляет JSON с указанным HTTP-статусом.
func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
