package alerts

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// alertResponse описывает запись журнала в JSON.
type alertResponse struct {
	ID                     int64      `json:"id"`
	PVZID                  string     `json:"pvz_id"`
	HourStart              time.Time  `json:"hour_start"`
	Threshold              int16      `json:"threshold"`
	CreatedAt              time.Time  `json:"created_at"`
	AcknowledgedAt         *time.Time `json:"acknowledged_at"`
	AcknowledgedByUserID   *int64     `json:"acknowledged_by_user_id"`
	AcknowledgementComment *string    `json:"acknowledgement_comment"`
	ReactionSeconds        *int64     `json:"reaction_seconds"`
}

// newAlertResponse подготавливает оповещение и время реакции для ответа API.
func newAlertResponse(item Alert) alertResponse {
	var reactionSeconds *int64
	if item.AcknowledgedAt != nil {
		seconds := int64(item.AcknowledgedAt.Sub(item.CreatedAt) / time.Second)
		reactionSeconds = &seconds
	}
	return alertResponse{
		ID:                     item.ID,
		PVZID:                  item.PVZCode,
		HourStart:              item.HourStart,
		Threshold:              item.Threshold,
		CreatedAt:              item.CreatedAt,
		AcknowledgedAt:         item.AcknowledgedAt,
		AcknowledgedByUserID:   item.AcknowledgedByUserID,
		AcknowledgementComment: item.AcknowledgementComment,
		ReactionSeconds:        reactionSeconds,
	}
}

// ListHandler возвращает журнал оповещений супервайзера.
func ListHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		items, err := service.List(r.Context(), user)
		if errors.Is(err, auth.ErrPVZAccessDenied) {
			writeError(w, http.StatusForbidden, "FORBIDDEN", "only supervisors can read alerts")
			return
		}
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to read alerts")
			return
		}

		response := make([]alertResponse, 0, len(items))
		for _, item := range items {
			response = append(response, newAlertResponse(item))
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(response)
	}
}

// writeError отправляет ошибку в формате API.
func writeError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"code": code, "message": message})
}

// acknowledgeRequest содержит комментарий супервайзера к оповещению.
type acknowledgeRequest struct {
	Comment string `json:"comment"`
}

// AcknowledgeHandler принимает отметку «Принял меры».
func AcknowledgeHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "id must be a positive integer")
			return
		}

		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writeError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request acknowledgeRequest
		if err := decoder.Decode(&request); err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		item, err := service.Acknowledge(r.Context(), user, id, request.Comment)
		switch {
		case errors.Is(err, ErrInvalidAcknowledgement):
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case errors.Is(err, auth.ErrPVZAccessDenied):
			writeError(w, http.StatusForbidden, "FORBIDDEN", "only supervisors can acknowledge alerts")
		case errors.Is(err, ErrAlertNotFound):
			writeError(w, http.StatusNotFound, "ALERT_NOT_FOUND", err.Error())
		case err != nil:
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to acknowledge alert")
		default:
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(newAlertResponse(item))
		}
	}
}
