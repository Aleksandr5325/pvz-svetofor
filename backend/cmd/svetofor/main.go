// Package main содержит точку входа бэкенда «ПВЗ-Светофор».
package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/httpserver"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/postgres"
	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/health"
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
	cfg, err := postgres.NewConfig()
	if err != nil {
		return err
	}

	httpCfg, err := httpserver.NewConfig()
	if err != nil {
		return err
	}

	pool, err := postgres.NewPool(ctx, cfg)
	if err != nil {
		return err
	}
	defer pool.Close()

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health/ready", health.ReadinessHandler(pool))

	fmt.Println("Запуск HTTP-сервера на", httpCfg.Addr)
	return httpserver.Run(ctx, httpCfg, mux)
}
