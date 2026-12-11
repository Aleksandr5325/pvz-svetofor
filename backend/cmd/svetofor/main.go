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
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/network"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/operations"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/overload"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/pvz"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/regions"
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

	regionService := regions.NewService(regions.NewRepository(pool))
	mux.HandleFunc("GET /api/v1/regions", auth.RequireUser(authService, regions.ListHandler(regionService)))
	mux.HandleFunc("PUT /api/v1/regions/{region_id}", auth.RequireUser(authService, regions.UpdateHandler(regionService)))
	mux.HandleFunc("POST /api/v1/regions", auth.RequireUser(authService, regions.CreateHandler(regionService)))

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

	pvzRepository := pvz.NewRepository(pool)
	pvzService := pvz.NewService(pvzRepository, authService, loadService, moscow)
	listPVZ := auth.RequireUser(authService, pvz.ListHandler(pvzService))
	mux.HandleFunc("GET /pvz", listPVZ)
	mux.HandleFunc("GET /api/v1/pvz", listPVZ)
	mux.HandleFunc("PUT /api/v1/pvz/{pvz_id}", auth.RequireUser(authService, pvz.UpdateHandler(pvzService)))
	mux.HandleFunc("POST /api/v1/pvz", auth.RequireUser(authService, pvz.CreateHandler(pvzService)))
	mux.HandleFunc("PUT /api/v1/pvz/{pvz_id}/coordinates", auth.RequireUser(authService, pvz.UpdateCoordinatesHandler(pvzService)))
	mux.HandleFunc("GET /api/v1/pvz/{pvz_id}/schedule", auth.RequireUser(authService, pvz.GetScheduleHandler(pvzService)))
	mux.HandleFunc("PUT /api/v1/pvz/{pvz_id}/schedule", auth.RequireUser(authService, pvz.SaveScheduleHandler(pvzService)))
	mux.HandleFunc("GET /api/v1/pvz/{pvz_id}/capacity", auth.RequireUser(authService, pvz.ListCapacityHandler(pvzService)))
	mux.HandleFunc("POST /api/v1/pvz/{pvz_id}/capacity", auth.RequireUser(authService, pvz.AddCapacityHandler(pvzService)))

	networkRepository := network.NewRepository(pool)
	networkService := network.NewService(networkRepository, pvzRepository, loadService)
	mux.HandleFunc(
		"GET /api/v1/network/settings",
		auth.RequireUser(authService, network.GetSettingsHandler(networkService)),
	)
	mux.HandleFunc(
		"PUT /api/v1/network/settings/radius",
		auth.RequireUser(authService, network.UpdateRadiusHandler(networkService)),
	)
	mux.HandleFunc(
		"PUT /api/v1/network/settings/analysis",
		auth.RequireUser(authService, network.UpdateAnalysisThresholdsHandler(networkService)),
	)
	mux.HandleFunc(
		"GET /api/v1/analysis/candidates",
		auth.RequireUser(authService, network.AnalyzeHandler(networkService, moscow)),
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
	terminalKey := os.Getenv("TERMINAL_API_KEY")
	oneCKey := os.Getenv("ONEC_API_KEY")
	if oneCKey != "" && oneCKey == terminalKey {
		return fmt.Errorf("ONEC_API_KEY must differ from TERMINAL_API_KEY")
	}

	mux.HandleFunc(
		"POST /operations/events",
		operations.IngestBatchHandler(operationsService, terminalKey),
	)
	mux.HandleFunc(
		"GET /api/v1/sync/1c/operations",
		operations.SyncOperationsHandler(operationsService, oneCKey),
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
