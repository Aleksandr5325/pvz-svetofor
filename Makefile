.DEFAULT_GOAL := help

.PHONY: help env-up env-down run test

help:
	@printf '%s\n' \
		'make env-up    запустить PostgreSQL и дождаться готовности' \
		'make env-down  остановить PostgreSQL' \
		'make run       запустить Go-сервер' \
		'make test      запустить проверки Go'

env-up:
	docker compose up -d --wait postgres

env-down:
	docker compose stop postgres

run:
	@test -f .env || { echo 'Создай .env из .env.example' >&2; exit 1; }
	set -a && . ./.env && cd backend && go run ./cmd/svetofor

test:
	cd backend && go vet ./... && go test ./...