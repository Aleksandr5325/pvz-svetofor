package load

import (
	"bytes"
	"encoding/csv"
	"net/http"
	"strconv"
)

// writeReportCSV выгружает почасовые строки отчёта в CSV.
func writeReportCSV(w http.ResponseWriter, rows []hourResponse) {
	records := make([][]string, 0, len(rows)+1)
	records = append(records, []string{"pvz_id", "date", "hour", "ops", "capacity", "load"})

	for _, row := range rows {
		if row.Capacity == nil || row.Load == nil {
			writeReportError(w, http.StatusUnprocessableEntity, "MISSING_CAPACITY", "capacity is missing for a working hour")
			return
		}

		records = append(records, []string{
			row.PVZID,
			row.Date,
			strconv.Itoa(row.Hour),
			strconv.FormatInt(row.Ops, 10),
			strconv.Itoa(*row.Capacity),
			strconv.FormatFloat(*row.Load, 'f', 2, 64),
		})
	}

	var body bytes.Buffer
	if err := csv.NewWriter(&body).WriteAll(records); err != nil {
		writeReportError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to encode report CSV")
		return
	}

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="load.csv"`)
	_, _ = w.Write(body.Bytes())
}
