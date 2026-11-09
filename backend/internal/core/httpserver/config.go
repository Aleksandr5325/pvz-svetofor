package httpserver

import (
	"fmt"
	"os"
	"time"
)

// Config содержит адрес HTTP-сервера и время на плавную остановку.
type Config struct {
	Addr            string
	ShutdownTimeout time.Duration
}

// NewConfig читает настройки HTTP-сервера из окружения.
func NewConfig() (Config, error) {
	cfg := Config{
		Addr:            "127.0.0.1:8081",
		ShutdownTimeout: 5 * time.Second,
	}

	if addr := os.Getenv("HTTP_ADDR"); addr != "" {
		cfg.Addr = addr
	}

	if value := os.Getenv("HTTP_SHUTDOWN_TIMEOUT"); value != "" {
		timeout, err := time.ParseDuration(value)
		if err != nil {
			return Config{}, fmt.Errorf("parse HTTP_SHUTDOWN_TIMEOUT: %w", err)
		}
		if timeout <= 0 {
			return Config{}, fmt.Errorf("HTTP_SHUTDOWN_TIMEOUT must be positive")
		}
		cfg.ShutdownTimeout = timeout
	}

	return cfg, nil
}
