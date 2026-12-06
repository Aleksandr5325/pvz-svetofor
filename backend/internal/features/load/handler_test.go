package load

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

// TestReportHandlerRejectsInvalidDate проверяет отказ до вызова сервиса.
func TestReportHandlerRejectsInvalidDate(t *testing.T) {
	request := httptest.NewRequest(
		http.MethodGet,
		"/reports/load?pvz_id=PVZ-001&from=2026-02-30&to=2026-03-01",
		nil,
	)
	response := httptest.NewRecorder()

	ReportHandler(nil, nil, time.UTC)(response, request, auth.User{})

	if response.Code != http.StatusBadRequest {
		t.Errorf("status = %d, want %d", response.Code, http.StatusBadRequest)
	}
}
