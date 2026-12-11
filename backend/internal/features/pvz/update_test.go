package pvz

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

func TestUpdateValidationBeforeDatabase(t *testing.T) {
	for _, tc := range []struct {
		name   string
		role   string
		body   string
		status int
	}{
		{"operator denied", "operator", "{}", 403},
		{"path mismatch", "admin", `{"id":"OTHER","name":"Point","address":"Street","region_id":"test"}`, 400},
		{"invalid date", "admin", `{"id":"PVZ-001","name":"Point","address":"Street","region_id":"test","closed_on":"2026-99-99"}`, 400},
		{"invalid coordinates", "admin", `{"id":"PVZ-001","name":"Point","address":"Street","region_id":"test","coordinates":[181,55]}`, 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest("PUT", "/api/v1/pvz/PVZ-001", strings.NewReader(tc.body))
			r.SetPathValue("pvz_id", "PVZ-001")
			r.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			UpdateHandler(nil)(w, r, auth.User{Role: tc.role, IsActive: true})
			if w.Code != tc.status {
				t.Fatalf("status %d, want %d", w.Code, tc.status)
			}
		})
	}
}
