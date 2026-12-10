package mailqueue

import (
	"context"
	"fmt"
	"time"

	"go.uber.org/zap"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/mailer"
)

// Run отправляет готовые письма и ждёт новые задания до остановки приложения.
func Run(
	ctx context.Context,
	log *zap.Logger,
	repository *Repository,
	sender *mailer.SMTPSender,
	location *time.Location,
) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	send := func(ctx context.Context, job emailJob) error {
		hour := job.hourStart.In(location).Format("02.01.2006 15:04")
		subject := "Перегрузка ПВЗ " + job.pvzCode
		body := fmt.Sprintf("ПВЗ %s достиг порога загрузки %d%% за час с %s (МСК).\nОткройте уведомление и зафиксируйте, какие меры приняли.",
			job.pvzCode, job.threshold, hour)
		if job.kind == "reaction_overdue" {
			subject = "Напоминание по ПВЗ " + job.pvzCode
			body = fmt.Sprintf("ПВЗ %s достиг порога загрузки %d%% за час с %s (МСК).\nНа момент проверки отметки «Принял меры» ещё не было. Откройте журнал уведомлений.",
				job.pvzCode, job.threshold, hour)
		}
		return sender.Send(ctx, job.recipient, subject, body)
	}

	for {
		for ctx.Err() == nil {
			attemptCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
			processed, err := repository.processNext(attemptCtx, send)
			cancel()

			if err != nil {
				log.Warn("email attempt failed", zap.Error(err))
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
