// Package logger создаёт структурированный логгер приложения.
package logger

import (
	"fmt"
	"os"
	"strconv"

	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

// Config содержит минимальный уровень логирования и формат вывода.
type Config struct {
	Level string
	JSON  bool
}

// NewConfig читает настройки логгера из окружения.
func NewConfig() (Config, error) {
	cfg := Config{Level: "info"}

	if level := os.Getenv("LOGGER_LEVEL"); level != "" {
		cfg.Level = level
	}

	if value := os.Getenv("LOGGER_JSON"); value != "" {
		enabled, err := strconv.ParseBool(value)
		if err != nil {
			return Config{}, fmt.Errorf("parse LOGGER_JSON: %w", err)
		}
		cfg.JSON = enabled
	}

	return cfg, nil
}

// New создаёт логгер с заданным уровнем и форматом вывода.
func New(cfg Config) (*zap.Logger, error) {
	level, err := zapcore.ParseLevel(cfg.Level)
	if err != nil {
		return nil, fmt.Errorf("parse LOGGER_LEVEL: %w", err)
	}

	zapCfg := zap.NewDevelopmentConfig()
	if cfg.JSON {
		zapCfg = zap.NewProductionConfig()
	}
	zapCfg.Level = zap.NewAtomicLevelAt(level)

	return zapCfg.Build()
}
