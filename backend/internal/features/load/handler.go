package load

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// parseReportPeriod преобразует даты отчёта в интервал [from, to)
func parseReportPeriod(
	fromDate, toDate string, location *time.Location,
) (time.Time, time.Time, error) {
	from, err := time.ParseInLocation(time.DateOnly, fromDate, location)
	if err != nil {
		return time.Time{}, time.Time{}, fmt.Errorf("invalid from date: %w", err)
	}

	lastDay, err := time.ParseInLocation(time.DateOnly, toDate, location)
	if err != nil {
		return time.Time{}, time.Time{}, fmt.Errorf("invalid to date: %w", err)
	}
	if lastDay.Before(from) {
		return time.Time{}, time.Time{}, errors.New("to date must be on or after from date")
	}

	return from, lastDay.AddDate(0, 0, 1), nil
}

// hourResponse описывает строку почасового отчёта в JSON.
type hourResponse struct {
	PVZID    string   `json:"pvz_id"`
	Date     string   `json:"date"`
	Hour     int      `json:"hour"`
	Ops      int64    `json:"ops"`
	Capacity *int     `json:"capacity"`
	Load     *float64 `json:"load"`
}

// ReportHandler формирует почасовой отчёт для одного ПВЗ.
func ReportHandler(
	service *Service, authService *auth.Service, location *time.Location,
) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		query := r.URL.Query()
		pvzCode := query.Get("pvz_id")
		if pvzCode == "" {
			writeReportError(w, http.StatusBadRequest, "VALIDATION_ERROR", "pvz_id is required")
			return
		}

		from, to, err := parseReportPeriod(query.Get("from"), query.Get("to"), location)
		if err != nil {
			writeReportError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			return
		}

		allowed, err := authService.CanViewPVZ(r.Context(), user, pvzCode)
		if err != nil {
			writeReportError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to check PVZ access")
			return
		}
		if !allowed {
			writeReportError(w, http.StatusForbidden, "FORBIDDEN", "access to this PVZ is denied")
			return
		}

		hours, err := service.CalculatePeriod(r.Context(), pvzCode, from, to)
		if err != nil {
			writeReportError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to calculate load")
			return
		}

		rows := make([]hourResponse, 0, len(hours))
		for _, hour := range hours {
			local := hour.HourStart.In(location)
			rows = append(rows, hourResponse{
				PVZID:    pvzCode,
				Date:     local.Format(time.DateOnly),
				Hour:     local.Hour(),
				Ops:      hour.Operations,
				Capacity: hour.OpsPerHour,
				Load:     hour.LoadPercent,
			})
		}

		writeReportJSON(w, http.StatusOK, map[string][]hourResponse{"rows": rows})
	}
}

// writeReportError отправляет ошибку в общем формате API.
func writeReportError(w http.ResponseWriter, status int, code, message string) {
	writeReportJSON(w, status, map[string]string{"code": code, "message": message})
}

// writeReportJSON отправляет JSON с указанным HTTP-статусом.
func writeReportJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
