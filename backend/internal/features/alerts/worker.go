package alerts

import (
	"context"
	"time"

	"go.uber.org/zap"
)

// Run обрабатывает задания на проверку загрузки до отмены контекста.
func (s *Service) Run(ctx context.Context, log *zap.Logger) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	for {
		for range 16 {
			if ctx.Err() != nil {
				return
			}

			checkCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			processed, err := s.repository.processNextCheck(checkCtx, s.CheckHour)
			cancel()

			if err != nil {
				if ctx.Err() == nil {
					log.Warn("load alert check failed", zap.Error(err))
				}
				break
			}
			if !processed {
				break
			}
		}

		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
