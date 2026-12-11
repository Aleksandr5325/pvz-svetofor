package pvz

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// UpdateHandler изменяет справочные данные и дату закрытия, сохраняя историю операций.
func UpdateHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		if !user.IsActive || user.Role != "admin" {
			writePointError(w, 403, "FORBIDDEN", "only an active admin can update PVZ")
			return
		}
		mediaType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if mediaType != "application/json" {
			writePointError(w, 415, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 8192)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()
		var input struct {
			ID          string      `json:"id"`
			Name        string      `json:"name"`
			Address     string      `json:"address"`
			RegionID    string      `json:"region_id"`
			ClosedOn    *string     `json:"closed_on"`
			Coordinates *[2]float64 `json:"coordinates"`
		}
		if decoder.Decode(&input) != nil || decoder.Decode(new(any)) != io.EOF {
			writePointError(w, 400, "VALIDATION_ERROR", "invalid JSON")
			return
		}
		input.Name = strings.TrimSpace(input.Name)
		input.Address = strings.TrimSpace(input.Address)
		if input.ID != r.PathValue("pvz_id") || !pointCodePattern.MatchString(input.ID) || input.Name == "" ||
			input.Address == "" || input.RegionID == "" {
			writePointError(w, 400, "VALIDATION_ERROR", ErrInvalidPoint.Error())
			return
		}
		var closedOn *time.Time
		if input.ClosedOn != nil {
			date, err := time.Parse("2006-01-02", *input.ClosedOn)
			if err != nil {
				writePointError(w, 400, "VALIDATION_ERROR", "expected closed_on YYYY-MM-DD")
				return
			}
			closedOn = &date
		}
		var latitude, longitude *float64
		if input.Coordinates != nil {
			longitude, latitude = &input.Coordinates[0], &input.Coordinates[1]
			if *longitude < -180 || *longitude > 180 || *latitude < -90 || *latitude > 90 {
				writePointError(w, 400, "VALIDATION_ERROR", "invalid coordinates")
				return
			}
		}
		point, err := service.repository.Update(r.Context(), Point{Code: input.ID, Name: input.Name, Address: input.Address, RegionCode: input.RegionID, ClosedOn: closedOn, Latitude: latitude, Longitude: longitude})
		if errors.Is(err, pgx.ErrNoRows) {
			writePointError(w, 404, "NOT_FOUND", ErrPointNotFound.Error())
			return
		}
		var dbErr *pgconn.PgError
		if errors.As(err, &dbErr) && (dbErr.Code == "23503" || dbErr.Code == "23514") {
			writePointError(w, 400, "VALIDATION_ERROR", "check region and closing date (must be on or after opening)")
			return
		}
		if err != nil {
			writePointError(w, 500, "INTERNAL_ERROR", "failed to update PVZ")
			return
		}
		local := time.Now().In(service.location).Format("2006-01-02")
		active := point.ClosedOn == nil || local < point.ClosedOn.Format("2006-01-02")
		writeJSON(w, 200, newPointResponse(PointStatus{Point: point, IsActive: active}))
	}
}
