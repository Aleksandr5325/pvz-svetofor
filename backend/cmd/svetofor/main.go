// Package main содержит точку входа бэкенда «ПВЗ-Светофор».
package main

import (
	"context"
	"fmt"
	"os"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/postgres"
)

// main запускает приложение и завершает процесс с кодом 1 при ошибке.
func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

// run читает конфигурацию, проверяет доступность PostgreSQL и закрывает пул.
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

	fmt.Println("PostgreSQL доступен")
	return nil
}
