// Package main содержит точку входа бэкенда «ПВЗ-Светофор».
package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"time"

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
	cfg, err := postgres.NewConfig()
	if err != nil {
		return err
	}

	pool, err := postgres.NewPool(context.Background(), cfg)
	if err != nil {
		return err
	}
	defer pool.Close()

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health/ready", health.ReadinessHandler(pool))

	server := &http.Server{
		Addr:              "127.0.0.1:8081",
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	fmt.Println("HTTP-сервер слушает 127.0.0.1:8081")
	return server.ListenAndServe()
}
