package mailqueue

import (
	"context"
	"fmt"
	"net/url"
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
	inviteTokenCipher *mailer.InviteTokenCipher,
	inviteWebURL *url.URL,
) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	send := func(ctx context.Context, job emailJob) error {
		if job.kind == "invitation" {
			if inviteTokenCipher == nil || inviteWebURL == nil {
				return fmt.Errorf("invitation email is not configured")
			}
			token, err := inviteTokenCipher.Open(job.encryptedToken, job.recipient)
			if err != nil {
				return err
			}

			link := *inviteWebURL
			link.Fragment = "register/" + token
			body := fmt.Sprintf("Вас пригласили в «ПВЗ-Светофор».\nОткройте ссылку и задайте имя и пароль.\n\n%s\n\nСсылка действует 24 часа с момента выпуска.", link.String())
			return sender.Send(ctx, job.recipient, "Приглашение в «ПВЗ-Светофор»", body)
		}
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
