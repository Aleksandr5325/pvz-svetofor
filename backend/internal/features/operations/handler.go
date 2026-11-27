package operations

import (
	"crypto/subtle"
	"encoding/json"
	"io"
	"net/http"
	"time"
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
