# ПВЗ-Светофор

Мониторинг загрузки пунктов выдачи заказов маркетплейса. Система считает загрузку каждого ПВЗ по часам — сколько операций прошло за час относительно пропускной способности пункта, — предупреждает о перегрузках и показывает KPI. Зелёный, жёлтый и красный — уровни загрузки, отсюда название.

Командный учебный проект по дисциплине «Основы проектной деятельности» (РТУ МИРЭА), кейс 9 «Пункты выдачи маркетплейса». Все данные синтетические.

В ветке `dev` Go API поддерживает вход, сессии, ручной и терминальный приём операций, почасовой отчёт и выгрузку CSV. Веб-приложение показывает основные экраны на демоданных. Подключение веба к Go, импорт CSV с журналом и сверка отчёта 1С относятся к сквозной приёмке.

## Документы

[Итоговый комплект из 32 пунктов](docs/final-documents.md) содержит пути к документам, данным, проверкам и презентации.

Управление проектом:

- [Карточка проекта](docs/card.md)
- [Устав проекта](docs/charter.md)
- [MoSCoW — приоритеты требований](docs/analysis/MoSCoW.md)
- [Метрики успеха](docs/analysis/success-metrics.md)
- [Реестр запросов на изменения](docs/management/changes.md)
- [Задачи и компоненты бэкенда](docs/management/backend-tasks.md)
- [Пакеты работ и задачи команды](docs/management/team-work.md)
- [Порядок работ, итерации и загрузка](docs/management/iteration-plan.md)
- [Журнал встреч и поручений](docs/management/meetings.md)
- [Журнал прогресса M1–M3](docs/04-progress.md)
- [Команда, RACI и компетенции](TEAM.md)
- [Правила работы с задачами и PR](CONTRIBUTING.md)

Аналитика:

- [Анализ аналогов](docs/analysis/market.md)
- [Инсайты и требования](docs/analysis/requirements.md)
- [Vision, целевая аудитория и границы системы](docs/analysis/vision.md)

Архитектура и данные:

- [Акторы и use case](docs/architecture/use-cases.md)
- [C4 Context Diagram](docs/architecture/c4-context.png)
- [C4 Container Diagram](docs/architecture/c4-container.svg)
- [C4 Component Diagram — Go-бэкенд](docs/architecture/c4-component-backend.svg)
- [C4 Component Diagram — веб-приложение](docs/architecture/c4-component-frontend.svg)
- [C4 Component Diagram — эмулятор терминалов](docs/architecture/c4-component-emulator.svg)
- [C4 Component Diagram — конфигурация 1С](docs/architecture/c4-component-1c.svg)
- [Трассируемость требований](docs/architecture/traceability.md)
- [Список сущностей](docs/data/entities.md)
- [Описание архитектуры](docs/03-architecture.md)
- [ERD](docs/images/erd.png)
- [Демо-данные T1 и T2](data/sample/README.md)
- [Приёмочные проверки](tests/README.md)

## Запуск бэкенда

Нужны Go версии из [backend/go.mod](backend/go.mod) и Docker Compose. Если локального `.env` ещё нет, скопируйте [шаблон](.env.example) и задайте параметры базы и ключ терминала.

```bash
make run
```

Команда поднимает PostgreSQL, применяет миграции, запускает Mailpit и Go-сервер. Тестовые письма доступны в веб-интерфейсе [Mailpit](http://127.0.0.1:8025).

Проверка доступности на локальном адресе по умолчанию:

```bash
curl -i http://127.0.0.1:8081/health/ready
make test
```

Для сверки с эталоном используйте отдельную демонстрационную базу и [инструкцию к наборам данных](data/sample/README.md). Для обычного показа веб-экранов достаточно запуска Vite.

## Эмулятор терминала

Нужны Node.js, запущенный Go API и подготовленные ПВЗ. Для демо выполните в базе сначала [setup-t2.sql](data/sample/setup-t2.sql), затем [setup-live.sql](data/sample/setup-live.sql). Точки `PVZ-101` и `PVZ-102` работают во вторник 15 декабря 2026 года с 09:00 до 20:00 МСК с мощностями 120 и 10 операций/ч. Расписание недельное, поэтому меняются все вторники.

Запуск из корня проекта в PowerShell:

```powershell
$env:TERMINAL_API_KEY = 'local-test-key'
node emulator/terminal.mjs live --normal PVZ-101 --busy PVZ-102
```

Ключ должен совпадать с `TERMINAL_API_KEY` у Go. Эмулятор отправляет операции с текущим временем компьютера. Остановка — Ctrl+C.

Эмулятор отправляет операции в Go API из командной строки. Подробные команды для PowerShell, непрерывный показ двух ПВЗ, проверка повторной доставки и запросы PostgreSQL приведены в [инструкции эмулятора](emulator/README.md).

## Команда

| Участник | Роль |
| --- | --- |
| Рожко Александр | тимлид, бэкенд (Go + PostgreSQL), дата-инженер |
| Юрченко Георгий | фронтенд, аналитик |
| Беюсов Арслан | эмулятор и админка, архитектор |
| Тимофеев Антон | 1С, отчётность |
| Котвицкий Андрей | 1С, QA и документация |

## Frontend

- [Запуск и структура frontend](frontend/README.md)
- [Задачи и компоненты фронтенда](docs/management/frontend-tasks.md)

Стек React + Vite + TypeScript + Bootstrap согласован с Арсланом. Карта требует собственного ключа Яндекс JS API.

Что работает сейчас (mock-сервисы, зеркало планируемого Go API):

- вход и регистрация по приглашению, роли и истечение сессии;
- экран оператора: приёмка/выдача/возврат, отказы (дубль, ПВЗ закрыт, недоступный пункт);
- дашборд с тепловой матрицей «дни × часы», метриками K1/K2 и различиями закрытого/пустого/0% часа;
- отчёт с фильтрами и выгрузкой CSV (сверяется с `testdata/t1/expected_load.csv`);
- уведомления с «Принял меры» и анализ кандидатов сети;
- Яндекс Карты с цветными маркерами и зонами обслуживания.

Запуск:

```sh
cd frontend
npm ci
npm run dev
```

Открывайте `http://localhost:5173` (для карты — именно `localhost`, в ключе Яндекса разрешён `localhost`, а не `127.0.0.1`).

Демо-аккаунты: `operator@pvz.demo / operator123`, `supervisor@pvz.demo / supervisor123`, `analyst@pvz.demo / analyst123`.
