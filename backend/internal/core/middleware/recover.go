package middleware

import (
	"net/http"

	"go.uber.org/zap"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/logger"
)

// Recover перехватывает панику обработчика, пишет её в лог и отвечает 500.
func Recover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recovered := recover(); recovered != nil {
				logger.FromContext(r.Context()).Error("HTTP handler panic",
					zap.Any("panic", recovered),
					zap.Stack("stack"),
				)
				http.Error(w, "interval server error", http.StatusInternalServerError)
			}
		}()

		next.ServeHTTP(w, r)
	})
}
