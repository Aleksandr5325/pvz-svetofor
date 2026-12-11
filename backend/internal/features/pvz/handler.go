package pvz

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// pointResponse описывает точку в JSON для списка и карты.
type pointResponse struct {
	ID          string      `json:"id"`
	ClosedOn    *string     `json:"closed_on"`
	Name        string      `json:"name"`
	Address     string      `json:"address"`
	RegionID    string      `json:"region_id"`
	Region      string      `json:"region"`
	Coordinates *[2]float64 `json:"coordinates"`
	IsActive    bool        `json:"is_active"`
	IsOpen      bool        `json:"is_open"`
	Operations  *int64      `json:"operations"`
	Capacity    *int        `json:"capacity"`
	LoadPercent *float64    `json:"load_percent"`
}

// ListHandler возвращает точки, доступные текущему пользователю.
func ListHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		points, err := service.List(r.Context(), user, r.URL.Query().Get("region_id"), time.Now())
		switch {
		case errors.Is(err, auth.ErrPVZAccessDenied):
			writeJSON(w, http.StatusForbidden, map[string]string{
				"code": "FORBIDDEN", "message": "access to the PVZ directory is denied",
			})
		case err != nil:
			writeJSON(w, http.StatusInternalServerError, map[string]string{
				"code": "INTERNAL_ERROR", "message": "failed to list PVZ",
			})
		default:
			response := make([]pointResponse, 0, len(points))
			for _, point := range points {
				response = append(response, newPointResponse(point))
			}
			writeJSON(w, http.StatusOK, response)
		}
	}
}

// writeJSON отправляет JSON с указанным HTTP-статусом.
func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

// createPointRequest содержит данные новой точки из админки.
type createPointRequest struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Address     string     `json:"address"`
	RegionID    string     `json:"region_id"`
	IsActive    *bool      `json:"is_active"`
	Coordinates []*float64 `json:"coordinates"`
}

// CreateHandler создаёт ПВЗ через серверную админку.
func CreateHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writePointError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request createPointRequest
		if err := decoder.Decode(&request); err != nil || request.IsActive == nil {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a JSON object with is_active")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		input := Point{
			Code: request.ID, Name: request.Name, Address: request.Address, RegionCode: request.RegionID,
		}
		if coordinates := request.Coordinates; coordinates != nil {
			if len(coordinates) != 2 || coordinates[0] == nil || coordinates[1] == nil {
				writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", ErrInvalidCoordinates.Error())
				return
			}
			input.Longitude, input.Latitude = coordinates[0], coordinates[1]
		}

		point, err := service.Create(r.Context(), user, input, *request.IsActive, time.Now())
		switch {
		case errors.Is(err, auth.ErrPVZAccessDenied):
			writePointError(w, http.StatusForbidden, "FORBIDDEN", "only an active admin can create PVZ")
		case errors.Is(err, ErrInvalidPoint), errors.Is(err, ErrPointRegionNotFound), errors.Is(err, ErrInvalidCoordinates):
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case errors.Is(err, ErrPointExists):
			writePointError(w, http.StatusConflict, "PVZ_EXISTS", err.Error())
		case err != nil:
			writePointError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to create PVZ")
		default:
			writeJSON(w, http.StatusCreated, newPointResponse(point))
		}
	}
}

// UpdateCoordinatesHandler сохраняет координаты существующего ПВЗ.
func UpdateCoordinatesHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writePointError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request struct {
			Coordinates []*float64 `json:"coordinates"`
		}
		if err := decoder.Decode(&request); err != nil {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		coordinates := request.Coordinates
		if len(coordinates) != 2 || coordinates[0] == nil || coordinates[1] == nil {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", ErrInvalidCoordinates.Error())
			return
		}

		pvzCode := r.PathValue("pvz_id")
		longitude, latitude := *coordinates[0], *coordinates[1]
		err = service.UpdateCoordinates(r.Context(), user, pvzCode, longitude, latitude)
		switch {
		case errors.Is(err, auth.ErrPVZAccessDenied):
			writePointError(w, http.StatusForbidden, "FORBIDDEN", "only an active admin can update PVZ coordinates")
		case errors.Is(err, ErrInvalidCoordinates):
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case errors.Is(err, ErrPointNotFound):
			writePointError(w, http.StatusNotFound, "PVZ_NOT_FOUND", err.Error())
		case err != nil:
			writePointError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to update PVZ coordinates")
		default:
			writeJSON(w, http.StatusOK, map[string]any{
				"pvz_id": pvzCode, "coordinates": [2]float64{longitude, latitude},
			})
		}
	}
}

// newPointResponse переводит данные ПВЗ в формат списка и админки.
func newPointResponse(point PointStatus) pointResponse {
	var coordinates *[2]float64
	if point.Longitude != nil && point.Latitude != nil {
		coordinates = &[2]float64{*point.Longitude, *point.Latitude}
	}
	var closedOn *string
	if point.ClosedOn != nil {
		value := point.ClosedOn.Format("2006-01-02")
		closedOn = &value
	}
	return pointResponse{
		ClosedOn: closedOn,
		ID:       point.Code, Name: point.Name, Address: point.Address,
		RegionID: point.RegionCode, Region: point.RegionName, Coordinates: coordinates,
		IsActive: point.IsActive, IsOpen: point.IsOpen, Operations: point.Operations,
		Capacity: point.Capacity, LoadPercent: point.LoadPercent,
	}
}

// writePointError отправляет ошибку в общем формате API.
func writePointError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{"code": code, "message": message})
}

// GetScheduleHandler возвращает недельный график доступного ПВЗ.
func GetScheduleHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		schedule, err := service.GetSchedule(r.Context(), user, r.PathValue("pvz_id"))
		writeScheduleResult(w, schedule, err)
	}
}

// SaveScheduleHandler принимает полную замену недельного графика.
func SaveScheduleHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writePointError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		pvzCode := r.PathValue("pvz_id")
		var request Schedule
		if err := decoder.Decode(&request); err != nil || request.PVZID != pvzCode || request.Rules == nil {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected matching pvz_id and rules array")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		schedule, err := service.SaveSchedule(r.Context(), user, pvzCode, request.Rules)
		writeScheduleResult(w, schedule, err)
	}
}

// writeScheduleResult отправляет расписание или соответствующую ошибку.
func writeScheduleResult(w http.ResponseWriter, schedule Schedule, err error) {
	switch {
	case errors.Is(err, auth.ErrPVZAccessDenied):
		writePointError(w, http.StatusForbidden, "FORBIDDEN", "access to the PVZ schedule is denied")
	case errors.Is(err, ErrInvalidSchedule):
		writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
	case errors.Is(err, ErrPointNotFound):
		writePointError(w, http.StatusNotFound, "PVZ_NOT_FOUND", err.Error())
	case err != nil:
		writePointError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "schedule request failed")
	default:
		writeJSON(w, http.StatusOK, schedule)
	}
}

// addCapacityRequest содержит новое значение мощности и время его вступления в силу.
type addCapacityRequest struct {
	EffectiveFrom time.Time `json:"effective_from"`
	OpsPerHour    int32     `json:"ops_per_hour"`
}

// ListCapacityHandler возвращает историю мощности ПВЗ.
func ListCapacityHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		history, err := service.ListCapacity(r.Context(), user, r.PathValue("pvz_id"))
		if err != nil {
			writeCapacityError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, history)
	}
}

// AddCapacityHandler добавляет новое значение мощности ПВЗ.
func AddCapacityHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writePointError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request addCapacityRequest
		if err := decoder.Decode(&request); err != nil {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		saved, err := service.AddCapacity(r.Context(), user, CapacityRecord{
			PVZID: r.PathValue("pvz_id"), EffectiveFrom: request.EffectiveFrom, OpsPerHour: request.OpsPerHour,
		})
		if err != nil {
			writeCapacityError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, saved)
	}
}

// writeCapacityError сопоставляет ошибку истории мощности с HTTP-статусом.
func writeCapacityError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, auth.ErrPVZAccessDenied):
		writePointError(w, http.StatusForbidden, "FORBIDDEN", "access to the PVZ capacity history is denied")
	case errors.Is(err, ErrInvalidCapacity):
		writePointError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
	case errors.Is(err, ErrPointNotFound):
		writePointError(w, http.StatusNotFound, "PVZ_NOT_FOUND", err.Error())
	case errors.Is(err, ErrCapacityExists):
		writePointError(w, http.StatusConflict, "CAPACITY_EXISTS", err.Error())
	default:
		writePointError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "capacity request failed")
	}
}
