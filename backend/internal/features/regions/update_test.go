package regions

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
)

func TestUpdateRejectsUnauthorizedAndInvalidRegion(t *testing.T) {
	for _, tc := range []struct {
		role, body string
		status     int
	}{
		{"operator", "{}", 403},
		{"admin", `{"id":"other","name":"Name","timezone":"Europe/Moscow"}`, 400},
		{"admin", `{"id":"test","name":" ","timezone":"Europe/Moscow"}`, 400},
		{"admin", `{"id":"test","name":"Name","timezone":"Europe/Moscow"} {}`, 400},
	} {
		r := httptest.NewRequest("PUT", "/api/v1/regions/test", strings.NewReader(tc.body))
		r.SetPathValue("region_id", "test")
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		UpdateHandler(nil)(w, r, auth.User{Role: tc.role, IsActive: true})
		if w.Code != tc.status {
			t.Fatalf("status %d, want %d", w.Code, tc.status)
		}
	}
}
