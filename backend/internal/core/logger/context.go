package logger

import (
	"context"

	"go.uber.org/zap"
)

// ctxKey служит ключом для логгера в контексте запроса.
type ctxKey struct{}

// ToContext возвращает контекст с логгером запроса.
func ToContext(ctx context.Context, log *zap.Logger) context.Context {
	return context.WithValue(ctx, ctxKey{}, log)
}

// FromContext возвращает логгер запроса или логгер без вывода.
func FromContext(ctx context.Context) *zap.Logger {
	if log, ok := ctx.Value(ctxKey{}).(*zap.Logger); ok {
		return log
	}
	return zap.NewNop()
}
