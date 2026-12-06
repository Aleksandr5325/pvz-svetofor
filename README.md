# ПВЗ-Светофор

Мониторинг загрузки пунктов выдачи заказов маркетплейса. Система считает загрузку каждого ПВЗ по часам — сколько операций прошло за час относительно пропускной способности пункта, — предупреждает о перегрузках и показывает KPI. Зелёный, жёлтый и красный — уровни загрузки, отсюда название.

Командный учебный проект по дисциплине «Основы проектной деятельности» (РТУ МИРЭА), кейс 9 «Пункты выдачи маркетплейса». Все данные синтетические.

Статус: документация, каркас Go-бэкенда (доступен `GET /health/ready`) и frontend с основными экранами на mock-данных. Пользовательская интеграция с Go API — следующий этап.

## Документы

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

Аналитика:

- [Анализ аналогов](docs/analysis/market.md)
- [Инсайты и требования](docs/analysis/requirements.md)
- [Vision, целевая аудитория и границы системы](docs/analysis/vision.md)

Архитектура и данные:

- [Акторы и use case](docs/architecture/use-cases.md)
- [C4 Context Diagram](docs/architecture/c4-context.png)
- [C4 Container Diagram](docs/architecture/c4-container.svg)
- [C4 Component Diagram — Go-бэкенд](docs/architecture/c4-component-backend.svg)
- [C4 Container Diagram](docs/architecture/c4-container.svg)
- [C4 Component Diagram — Go-бэкенд](docs/architecture/c4-component-backend.svg)
- [C4 Component Diagram — веб-приложение](docs/architecture/c4-component-frontend.svg)
- [C4 Component Diagram — эмулятор терминалов](docs/architecture/c4-component-emulator.svg)
- [C4 Component Diagram — конфигурация 1С](docs/architecture/c4-component-1c.svg)
- [Трассируемость требований](docs/architecture/traceability.md)
- [Список сущностей](docs/data/entities.md)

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
