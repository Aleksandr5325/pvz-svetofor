package regions

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// ListHandler возвращает список регионов.
func ListHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		items, err := service.List(r.Context(), user)
		if err != nil {
			writeRegionError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, items)
	}
}

// CreateHandler создаёт регион из одного JSON-объекта.
func CreateHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writeJSON(w, http.StatusUnsupportedMediaType, map[string]string{
				"code": "UNSUPPORTED_MEDIA_TYPE", "message": "expected application/json",
			})
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var item Region
		if err := decoder.Decode(&item); err != nil {
			writeRegionError(w, ErrInvalidRegion)
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writeRegionError(w, ErrInvalidRegion)
			return
		}

		created, err := service.Create(r.Context(), user, item)
		if err != nil {
			writeRegionError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, created)
	}
}

// writeRegionError сопоставляет ошибку справочника с HTTP-статусом.
func writeRegionError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrForbidden):
		writeJSON(w, http.StatusForbidden, map[string]string{"code": "FORBIDDEN", "message": err.Error()})
	case errors.Is(err, ErrInvalidRegion):
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "VALIDATION_ERROR", "message": err.Error()})
	case errors.Is(err, ErrRegionExists):
		writeJSON(w, http.StatusConflict, map[string]string{"code": "REGION_EXISTS", "message": err.Error()})
	default:
		writeJSON(w, http.StatusInternalServerError, map[string]string{
			"code": "INTERNAL_ERROR", "message": "region directory request failed",
		})
	}
}

// writeJSON отправляет JSON с указанным статусом.
func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
