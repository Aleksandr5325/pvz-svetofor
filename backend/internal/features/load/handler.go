package load

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// ParseReportPeriod преобразует даты отчёта в интервал [from, to)
func ParseReportPeriod(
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

// reportResponse содержит почасовые строки и показатели отчёта.
type reportResponse struct {
	Rows []hourResponse `json:"rows"`
	KPI  reportKPI      `json:"kpi"`
}

// reportPVZCodes выбирает пункты для отчёта с учётом прав сотрудника.
func reportPVZCodes(
	ctx context.Context, authService *auth.Service, user auth.User,
	pvzCode, regionCode string,
) ([]string, error) {
	if pvzCode == "" {
		return authService.VisiblePVZCodes(ctx, user, regionCode)
	}

	allowed, err := authService.CanViewPVZ(ctx, user, pvzCode)
	if err != nil {
		return nil, err
	}
	if !allowed {
		return nil, auth.ErrPVZAccessDenied
	}

	return []string{pvzCode}, nil
}

// ReportHandler формирует почасовой отчёт для доступных пользователю ПВЗ.
func ReportHandler(
	service *Service, authService *auth.Service, location *time.Location,
) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		query := r.URL.Query()
		pvzCode := query.Get("pvz_id")

		from, to, err := ParseReportPeriod(query.Get("from"), query.Get("to"), location)
		if err != nil {
			writeReportError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			return
		}

		operationType := query.Get("type")
		switch operationType {
		case "", "in", "out", "return":
		default:
			writeReportError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid operation type")
			return
		}

		format := query.Get("format")
		if format != "" && format != "json" && format != "csv" {
			writeReportError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid report format")
			return
		}

		regionCode := query.Get("region_id")
		pvzCodes, err := reportPVZCodes(r.Context(), authService, user, pvzCode, regionCode)
		if errors.Is(err, auth.ErrPVZAccessDenied) {
			writeReportError(w, http.StatusForbidden, "FORBIDDEN", "access to this PVZ is denied")
			return
		}
		if err != nil {
			writeReportError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to check PVZ access")
			return
		}

		rows := make([]hourResponse, 0)
		var allHours []HourLoad

		for _, code := range pvzCodes {
			hours, err := service.CalculatePeriod(r.Context(), code, from, to, operationType, regionCode)
			if err != nil {
				writeReportError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to calculate load")
				return
			}

			allHours = append(allHours, hours...)
			for _, hour := range hours {
				local := hour.HourStart.In(location)
				rows = append(rows, hourResponse{
					PVZID:    code,
					Date:     local.Format(time.DateOnly),
					Hour:     local.Hour(),
					Ops:      hour.Operations,
					Capacity: hour.OpsPerHour,
					Load:     hour.LoadPercent,
				})
			}
		}

		if format == "csv" {
			writeReportCSV(w, rows)
			return
		}

		writeReportJSON(w, http.StatusOK, reportResponse{
			Rows: rows,
			KPI:  calculateKPI(allHours, location),
		})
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
