.DEFAULT_GOAL := help

.PHONY: help env-up env-down run test migrate-up

help:
	@printf '%s\n' \
		'make env-up    запустить PostgreSQL и дождаться готовности' \
		'make env-down  остановить PostgreSQL' \
		'make run       запустить PostgreSQL, применить миграции и запустить Mailpit и Go-сервер' \
		'make test      запустить проверки Go' \
		'make migrate-up применить миграции PostgreSQL'

env-up:
	docker compose up -d --wait postgres

migrate-up:
	docker compose run --rm migrate

env-down:
	docker compose stop postgres

run:
	@test -f .env || { echo 'Создай .env из .env.example' >&2; exit 1; }
	$(MAKE) migrate-up
	docker compose up -d --wait mailpit
	set -a && . ./.env && cd backend && go run ./cmd/svetofor

test:
	cd backend && go vet ./... && go test ./...
