package overload

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// planRequest описывает данные, которые отправляет супервайзер.
type planRequest struct {
	PVZID     string    `json:"pvz_id"`
	HourStart time.Time `json:"hour_start"`
	Measure   string    `json:"measure"`
}

// actionResponse описывает сохранённую меру в ответе API.
type actionResponse struct {
	PVZID           string    `json:"pvz_id"`
	HourStart       time.Time `json:"hour_start"`
	Measure         string    `json:"measure"`
	PlannedByUserID int64     `json:"planned_by_user_id"`
	PlannedAt       time.Time `json:"planned_at"`
}

// PlanHandler принимает запрос на сохранение меры по перегрузке.
func PlanHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writeError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		body, err := io.ReadAll(r.Body)
		if err != nil {
			var limitErr *http.MaxBytesError
			if errors.As(err, &limitErr) {
				writeError(w, http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE", "body exceeds 8 KiB")
				return
			}
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "failed to read request body")
			return
		}

		decoder := json.NewDecoder(bytes.NewReader(body))
		decoder.DisallowUnknownFields()

		var request *planRequest
		if err := decoder.Decode(&request); err != nil || request == nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON or hour_start is not RFC3339")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		action, err := service.Plan(r.Context(), user, request.PVZID, request.HourStart, request.Measure)
		if err != nil {
			switch {
			case errors.Is(err, ErrInvalidAction):
				writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			case errors.Is(err, auth.ErrPVZAccessDenied):
				writeError(w, http.StatusForbidden, "FORBIDDEN", "cannot plan an action for this PVZ")
			case errors.Is(err, ErrHourNotOverloaded):
				writeError(w, http.StatusConflict, "HOUR_NOT_OVERLOADED", err.Error())
			case errors.Is(err, ErrActionAlreadyPlanned):
				writeError(w, http.StatusConflict, "ACTION_ALREADY_PLANNED", err.Error())
			default:
				writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to plan overload action")
			}
			return
		}

		writeAction(w, http.StatusCreated, action)
	}
}

// writeError отправляет ошибку в формате API.
func writeError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"code": code, "message": message})
}

// GetHandler возвращает сохранённую меру по ПВЗ и часу.
func GetHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		query := r.URL.Query()
		hourStart, err := time.Parse(time.RFC3339, query.Get("hour_start"))
		if err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "hour_start must be RFC3339")
			return
		}

		action, found, err := service.FindByHour(r.Context(), user, query.Get("pvz_id"), hourStart)
		switch {
		case errors.Is(err, ErrInvalidAction):
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case errors.Is(err, auth.ErrPVZAccessDenied):
			writeError(w, http.StatusForbidden, "FORBIDDEN", "cannot read an action for this PVZ")
		case err != nil:
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to read overload action")
		case !found:
			writeError(w, http.StatusNotFound, "ACTION_NOT_FOUND", "no action planned for this PVZ and hour")
		default:
			writeAction(w, http.StatusOK, action)
		}
	}
}

// writeAction отправляет сохранённую меру в формате API.
func writeAction(w http.ResponseWriter, status int, action Action) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(actionResponse{
		PVZID:           action.PVZCode,
		HourStart:       action.HourStart,
		Measure:         action.Measure,
		PlannedByUserID: action.PlannedByUserID,
		PlannedAt:       action.PlannedAt,
	})
}
