// Package postgres читает настройки PostgreSQL и управляет пулом соединений.
package postgres

import (
	"fmt"
	"os"
)

// Config содержит настройки подключения к PostgreSQL.
type Config struct {
	Host     string
	Port     string
	User     string
	Password string
	Database string
}

// NewConfig читает настройки из окружения и проверяет обязательные поля.
func NewConfig() (Config, error) {
	cfg := Config{
		Host:     "127.0.0.1",
		Port:     "5433",
		User:     os.Getenv("POSTGRES_USER"),
		Password: os.Getenv("POSTGRES_PASSWORD"),
		Database: os.Getenv("POSTGRES_DB"),
	}

	if host := os.Getenv("POSTGRES_HOST"); host != "" {
		cfg.Host = host
	}
	if port := os.Getenv("POSTGRES_PORT"); port != "" {
		cfg.Port = port
	}

	if cfg.User == "" || cfg.Password == "" || cfg.Database == "" {
		return Config{}, fmt.Errorf("set POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB")
	}

	return cfg, nil
}
