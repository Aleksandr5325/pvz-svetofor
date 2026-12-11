package network

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// updateRadiusRequest содержит новый радиус в метрах.
type updateRadiusRequest struct {
	RadiusMeters int32 `json:"radius_meters"`
}

// GetSettingsHandler возвращает настройки сети авторизованному пользователю.
func GetSettingsHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, _ auth.User) {
		settings, err := service.GetSettings(r.Context())
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to read network settings")
			return
		}

		writeJSON(w, http.StatusOK, map[string]int{"radius_meters": settings.RadiusMeters})
	}
}

// UpdateRadiusHandler принимает и сохраняет новый радиус зоны.
func UpdateRadiusHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writeError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request updateRadiusRequest
		if err := decoder.Decode(&request); err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		settings, err := service.UpdateRadius(r.Context(), user, request.RadiusMeters)
		switch {
		case errors.Is(err, ErrSettingsForbidden):
			writeError(w, http.StatusForbidden, "FORBIDDEN", err.Error())
		case errors.Is(err, ErrInvalidRadius):
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case err != nil:
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to update network radius")
		default:
			writeJSON(w, http.StatusOK, map[string]int{"radius_meters": settings.RadiusMeters})
		}
	}
}

// writeError отправляет ошибку в общем формате API.
func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{"code": code, "message": message})
}

// writeJSON отправляет JSON с указанным HTTP-статусом.
func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
