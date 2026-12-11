// Package main содержит точку входа бэкенда «ПВЗ-Светофор».
package main

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"go.uber.org/zap"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/httpserver"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/logger"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/mailer"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/middleware"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/postgres"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/alerts"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/auth"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/health"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/load"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/mailqueue"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/operations"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/overload"
)

// main запускает приложение и завершает процесс с кодом 1 при ошибке.
func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

// run читает конфигурацию, подключает PostgreSQL и запускает HTTP-сервер.
func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	logCfg, err := logger.NewConfig()
	if err != nil {
		return err
	}

	log, err := logger.New(logCfg)
	if err != nil {
		return fmt.Errorf("init logger: %w", err)
	}
	defer func() { _ = log.Sync() }()

	cfg, err := postgres.NewConfig()
	if err != nil {
		return err
	}

	httpCfg, err := httpserver.NewConfig()
	if err != nil {
		return err
	}

	secureCookie := true
	if value := os.Getenv("AUTH_COOKIE_SECURE"); value != "" {
		secureCookie, err = strconv.ParseBool(value)
		if err != nil {
			return fmt.Errorf("parse AUTH_COOKIE_SECURE: %w", err)
		}
	}

	alertReminderAfter := 24 * time.Hour
	if value := os.Getenv("ALERT_REMINDER_AFTER"); value != "" {
		alertReminderAfter, err = time.ParseDuration(value)
		if err != nil {
			return fmt.Errorf("parse ALERT_REMINDER_AFTER: %w", err)
		}
		if alertReminderAfter <= 0 {
			return fmt.Errorf("ALERT_REMINDER_AFTER must be positive")
		}
	}

	pool, err := postgres.NewPool(ctx, cfg)
	if err != nil {
		return err
	}
	defer pool.Close()

	log.Info("connected to postgres",
		zap.String("host", cfg.Host),
		zap.String("database", cfg.Database),
	)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health/ready", health.ReadinessHandler(pool))

	var inviteTokenCipher *mailer.InviteTokenCipher
	var inviteWebURL *url.URL
	if key := os.Getenv("INVITE_MAIL_KEY"); key != "" {
		inviteTokenCipher, err = mailer.NewInviteTokenCipher(key)
		if err != nil {
			return err
		}

		webAddress := os.Getenv("INVITE_WEB_URL")
		if webAddress == "" {
			webAddress = "http://127.0.0.1:5173/"
		}
		inviteWebURL, err = url.Parse(webAddress)
		if err != nil || inviteWebURL.Hostname() == "" || inviteWebURL.User != nil ||
			(inviteWebURL.Scheme != "http" && inviteWebURL.Scheme != "https") ||
			inviteWebURL.Fragment != "" || inviteWebURL.RawQuery != "" {
			return fmt.Errorf("INVITE_WEB_URL must be an absolute HTTP or HTTPS URL without user info, query or fragment")
		}
	}

	authRepo := auth.NewRepository(pool)
	authService := auth.NewService(authRepo, inviteTokenCipher)

	mux.HandleFunc("POST /auth/login", auth.LoginHandler(authService, secureCookie))
	mux.HandleFunc("GET /auth/me", auth.CurrentUserHandler(authService))
	mux.HandleFunc("POST /auth/logout", auth.LogoutHandler(authService, secureCookie))
	mux.HandleFunc(
		"POST /auth/invitations",
		auth.RequireUser(authService, auth.IssueInvitationHandler(authService)),
	)
	mux.HandleFunc("POST /auth/invite/complete", auth.RegisterByInvitationHandler(authService))

	moscow, err := time.LoadLocation("Europe/Moscow")
	if err != nil {
		return fmt.Errorf("load report timezone: %w", err)
	}

	loadRepository := load.NewRepository(pool)
	loadService := load.NewService(loadRepository)
	mux.HandleFunc(
		"GET /reports/load",
		auth.RequireUser(authService, load.ReportHandler(loadService, authService, moscow)),
	)

	overloadRepository := overload.NewRepository(pool)
	overloadService := overload.NewService(overloadRepository, authService, loadService, moscow)
	mux.HandleFunc(
		"POST /overload-actions",
		auth.RequireUser(authService, overload.PlanHandler(overloadService)),
	)
	mux.HandleFunc(
		"GET /overload-actions",
		auth.RequireUser(authService, overload.GetHandler(overloadService)),
	)

	alertsRepository := alerts.NewRepository(pool)
	alertsService := alerts.NewService(alertsRepository, loadService, moscow)

	mux.HandleFunc(
		"GET /notifications",
		auth.RequireUser(authService, alerts.ListHandler(alertsService)),
	)

	mux.HandleFunc(
		"POST /notifications/{id}/ack",
		auth.RequireUser(authService, alerts.AcknowledgeHandler(alertsService)),
	)

	alertsCtx, cancelAlerts := context.WithCancel(ctx)
	alertsDone := make(chan struct{})
	go func() {
		defer close(alertsDone)
		alertsService.Run(alertsCtx, log, alertReminderAfter)
	}()
	defer func() {
		cancelAlerts()
		<-alertsDone
	}()

	smtpAddr := os.Getenv("SMTP_ADDR")
	smtpFrom := os.Getenv("SMTP_FROM")
	if smtpAddr != "" || smtpFrom != "" {
		sender, err := mailer.NewSMTPSender(smtpAddr, smtpFrom)
		if err != nil {
			return err
		}

		emailRepository := mailqueue.NewRepository(pool)
		emailCtx, cancelEmail := context.WithCancel(ctx)
		emailDone := make(chan struct{})
		go func() {
			defer close(emailDone)
			mailqueue.Run(emailCtx, log, emailRepository, sender, moscow, inviteTokenCipher, inviteWebURL)
		}()
		defer func() {
			cancelEmail()
			<-emailDone
		}()
	}

	operationsRepo := operations.NewRepository(pool)
	operationsService := operations.NewService(operationsRepo)
	mux.HandleFunc(
		"POST /operations/events",
		operations.IngestBatchHandler(operationsService, os.Getenv("TERMINAL_API_KEY")),
	)

	mux.HandleFunc(
		"POST /operations/manual",
		auth.RequireUser(authService, operations.IngestManualHandler(operationsService)),
	)

	mux.HandleFunc(
		"POST /operations/import",
		auth.RequireUser(authService, operations.ImportCSVHandler(operationsService)),
	)

	log.Info("starting HTTP server", zap.String("addr", httpCfg.Addr))

	handler := middleware.RequestID(log, middleware.AccessLog(middleware.Recover(mux)))
	return httpserver.Run(ctx, httpCfg, handler, log)
}
