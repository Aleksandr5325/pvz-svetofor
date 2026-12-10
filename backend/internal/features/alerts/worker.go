package alerts

import (
	"context"
	"time"

	"go.uber.org/zap"
)

// Run проверяет загрузку и ставит напоминания в очередь до отмены контекста.
func (s *Service) Run(ctx context.Context, log *zap.Logger, reminderAfter time.Duration) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	reminderTicker := time.NewTicker(time.Minute)
	defer reminderTicker.Stop()

	s.enqueueReminders(ctx, log, reminderAfter)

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
		case <-reminderTicker.C:
			s.enqueueReminders(ctx, log, reminderAfter)
		case <-ticker.C:
		}
	}
}

// enqueueReminders проверяет, по каким оповещениям уже истёк срок реакции.
func (s *Service) enqueueReminders(ctx context.Context, log *zap.Logger, reminderAfter time.Duration) {
	checkCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	cutoff := time.Now().Add(-reminderAfter)
	if err := s.repository.enqueueDueReminders(checkCtx, cutoff); err != nil && ctx.Err() == nil {
		log.Warn("enqueue alert reminders failed", zap.Error(err))
	}
}
