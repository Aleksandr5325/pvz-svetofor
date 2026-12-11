package regions

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
	"github.com/jackc/pgx/v5"
)

// UpdateHandler изменяет название региона с сохранением его кода.
func UpdateHandler(service *Service) func(http.ResponseWriter, *http.Request, auth.User) {
	return func(w http.ResponseWriter, r *http.Request, user auth.User) {
		if !user.IsActive || user.Role != "admin" {
			writeRegionError(w, ErrForbidden)
			return
		}
		mediaType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if mediaType != "application/json" {
			writeJSON(w, 415, map[string]string{"message": "expected application/json"})
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 8192)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()
		var item Region
		if decoder.Decode(&item) != nil || decoder.Decode(new(any)) != io.EOF {
			writeRegionError(w, ErrInvalidRegion)
			return
		}
		item.Name = strings.TrimSpace(item.Name)
		if item.ID != r.PathValue("region_id") || !regionCodePattern.MatchString(item.ID) ||
			item.Name == "" || utf8.RuneCountInString(item.Name) > 100 || item.Timezone != timezone {
			writeRegionError(w, ErrInvalidRegion)
			return
		}
		item, err := service.repository.Update(r.Context(), item)
		if errors.Is(err, pgx.ErrNoRows) {
			writeJSON(w, 404, map[string]string{"message": "region not found"})
			return
		}
		if err != nil {
			writeRegionError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, item)
	}
}
