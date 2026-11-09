// Package health проверяет готовность бэкенда принимать запросы.
package health

import (
	"context"
	"net/http"
	"time"
)

// pinger проверяет, доступна ли база данных.
type pinger interface {
	Ping(ctx context.Context) error
}

// ReadinessHandler отвечает 200 при доступной базе и 503 при сбое.
func ReadinessHandler(db pinger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()

		if err := db.Ping(ctx); err != nil {
			http.Error(w, "database unavailable", http.StatusServiceUnavailable)
			return
		}

		w.WriteHeader(http.StatusOK)
	}
}
