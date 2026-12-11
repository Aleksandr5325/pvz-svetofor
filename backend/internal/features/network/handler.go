package network

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/load"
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

		writeJSON(w, http.StatusOK, settings)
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

		var request updateRadiusRequest
		if !decodeSettingsJSON(w, r, &request) {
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
			writeJSON(w, http.StatusOK, settings)
		}
	}
}

// updateAnalysisThresholdsRequest содержит два обязательных порога в процентах.
type updateAnalysisThresholdsRequest struct {
	LowLoadPercent    *int `json:"low_load_percent"`
	MinOverlapPercent *int `json:"min_overlap_percent"`
}

// UpdateAnalysisThresholdsHandler сохраняет пороги анализа.
func UpdateAnalysisThresholdsHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var request updateAnalysisThresholdsRequest
		if !decodeSettingsJSON(w, r, &request) {
			return
		}
		if request.LowLoadPercent == nil || request.MinOverlapPercent == nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "both analysis thresholds are required")
			return
		}

		settings, err := service.UpdateAnalysisThresholds(r.Context(), user, *request.LowLoadPercent, *request.MinOverlapPercent)
		switch {
		case errors.Is(err, ErrSettingsForbidden):
			writeError(w, http.StatusForbidden, "FORBIDDEN", err.Error())
		case errors.Is(err, ErrInvalidAnalysisThresholds):
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case err != nil:
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to update network analysis thresholds")
		default:
			writeJSON(w, http.StatusOK, settings)
		}
	}
}

// AnalyzeHandler возвращает кандидатов анализа за выбранные даты.
func AnalyzeHandler(service *Service, location *time.Location) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		query := r.URL.Query()
		from, to, err := load.ParseReportPeriod(query.Get("from"), query.Get("to"), location)
		if err != nil {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			return
		}

		result, err := service.Analyze(r.Context(), user, from, to)
		switch {
		case errors.Is(err, ErrAnalysisForbidden):
			writeError(w, http.StatusForbidden, "FORBIDDEN", err.Error())
		case err != nil:
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to analyze PVZ network")
		default:
			writeJSON(w, http.StatusOK, result)
		}
	}
}

// decodeSettingsJSON читает один JSON-объект настроек в переданную структуру.
func decodeSettingsJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		writeError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
		return false
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()

	if err := decoder.Decode(target); err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
		return false
	}
	if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
		return false
	}

	return true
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
