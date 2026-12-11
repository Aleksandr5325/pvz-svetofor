package pvz

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository читает справочник ПВЗ из PostgreSQL.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository создаёт репозиторий справочника ПВЗ.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// ListByCodes возвращает точки с переданными кодами, отсортированные по коду.
func (r *Repository) ListByCodes(ctx context.Context, codes []string) ([]Point, error) {
	if len(codes) == 0 {
		return []Point{}, nil
	}
	return r.list(ctx, codes, "")
}

// ListByRegion возвращает точки региона. Пустой код означает все регионы.
func (r *Repository) ListByRegion(ctx context.Context, regionCode string) ([]Point, error) {
	return r.list(ctx, nil, regionCode)
}

// list выполняет общий запрос справочника ПВЗ.
func (r *Repository) list(ctx context.Context, codes []string, regionCode string) ([]Point, error) {
	const query = `
		SELECT p.code, p.name, p.address, p.region_code, r.name,
		       p.latitude, p.longitude, p.opened_on, p.closed_on
		FROM pvz AS p
		JOIN regions AS r ON r.code = p.region_code
		WHERE ($1::text[] IS NULL OR p.code = ANY($1::text[]))
		  AND ($2::text = '' OR p.region_code = $2)
		ORDER BY p.code
	`

	rows, err := r.pool.Query(ctx, query, codes, regionCode)
	if err != nil {
		return nil, fmt.Errorf("query PVZ directory: %w", err)
	}

	points, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Point])
	if err != nil {
		return nil, fmt.Errorf("read PVZ directory: %w", err)
	}
	return points, nil
}

// ErrPointExists означает, что код ПВЗ уже занят.
var ErrPointExists = errors.New("PVZ code already exists")

// ErrPointRegionNotFound означает, что указанный регион не существует.
var ErrPointRegionNotFound = errors.New("region not found")

// Create сохраняет новый ПВЗ и возвращает его данные.
func (r *Repository) Create(ctx context.Context, point Point) (Point, error) {
	const query = `
		WITH created AS (
			INSERT INTO pvz (code, name, address, region_code, opened_on, closed_on, latitude, longitude)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
			ON CONFLICT (code) DO NOTHING
			RETURNING code, name, address, region_code, latitude, longitude, opened_on, closed_on
		)
		SELECT p.code, p.name, p.address, p.region_code, r.name,
		       p.latitude, p.longitude, p.opened_on, p.closed_on
		FROM created AS p
		JOIN regions AS r ON r.code = p.region_code
	`

	var created Point
	err := r.pool.QueryRow(ctx, query,
		point.Code, point.Name, point.Address, point.RegionCode, point.OpenedOn, point.ClosedOn, point.Latitude, point.Longitude,
	).Scan(
		&created.Code, &created.Name, &created.Address, &created.RegionCode, &created.RegionName,
		&created.Latitude, &created.Longitude, &created.OpenedOn, &created.ClosedOn,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return Point{}, ErrPointExists
	}
	if err != nil {
		var dbErr *pgconn.PgError
		if errors.As(err, &dbErr) && dbErr.ConstraintName == "pvz_region_code_fkey" {
			return Point{}, ErrPointRegionNotFound
		}
		return Point{}, fmt.Errorf("create PVZ: %w", err)
	}
	return created, nil
}

// ErrPointNotFound означает, что ПВЗ с таким кодом отсутствует.
var ErrPointNotFound = errors.New("PVZ not found")

// UpdateCoordinates обновляет широту и долготу существующего ПВЗ.
func (r *Repository) UpdateCoordinates(ctx context.Context, pvzCode string, longitude, latitude float64) error {
	const query = `
		UPDATE pvz
		SET longitude = $2, latitude = $3
		WHERE code = $1
	`
	tag, err := r.pool.Exec(ctx, query, pvzCode, longitude, latitude)
	if err != nil {
		return fmt.Errorf("update PVZ coordinates: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrPointNotFound
	}
	return nil
}

// GetSchedule возвращает расписание с понедельника по воскресенье.
func (r *Repository) GetSchedule(ctx context.Context, pvzCode string) (Schedule, error) {
	const query = `
		SELECT d.day_of_week, COALESCE(left(s.open_time::text, 5), ''),
		       COALESCE(left(s.close_time::text, 5), ''), COALESCE(s.is_day_off, TRUE)
		FROM pvz AS p
		CROSS JOIN generate_series(1, 7) AS d(day_of_week)
		LEFT JOIN pvz_schedule AS s ON s.pvz_code = p.code AND s.day_of_week = d.day_of_week
		WHERE p.code = $1
		ORDER BY d.day_of_week
	`
	return r.readSchedule(ctx, pvzCode, query, pvzCode)
}

// SaveSchedule сохраняет семь правил одним запросом.
func (r *Repository) SaveSchedule(ctx context.Context, pvzCode string, rules []ScheduleRule) (Schedule, error) {
	const query = `
		WITH saved AS (
			INSERT INTO pvz_schedule (pvz_code, day_of_week, open_time, close_time, is_day_off)
			SELECT p.code, rule.day_of_week, NULLIF(rule.open_time, '')::time,
			       NULLIF(rule.close_time, '')::time, rule.is_day_off
			FROM pvz AS p
			CROSS JOIN jsonb_to_recordset($2::jsonb)
				AS rule(day_of_week smallint, open_time text, close_time text, is_day_off boolean)
			WHERE p.code = $1
			ORDER BY rule.day_of_week
			ON CONFLICT (pvz_code, day_of_week) DO UPDATE
			SET open_time = EXCLUDED.open_time, close_time = EXCLUDED.close_time, is_day_off = EXCLUDED.is_day_off
			RETURNING day_of_week, open_time, close_time, is_day_off
		)
		SELECT day_of_week, COALESCE(left(open_time::text, 5), ''),
		       COALESCE(left(close_time::text, 5), ''), is_day_off
		FROM saved
		ORDER BY day_of_week
	`
	return r.readSchedule(ctx, pvzCode, query, pvzCode, rules)
}

// readSchedule выполняет запрос и собирает строки недельного расписания.
func (r *Repository) readSchedule(ctx context.Context, pvzCode, query string, args ...any) (Schedule, error) {
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return Schedule{}, fmt.Errorf("query PVZ schedule: %w", err)
	}

	rules, err := pgx.CollectRows(rows, pgx.RowToStructByPos[ScheduleRule])
	if err != nil {
		return Schedule{}, fmt.Errorf("read PVZ schedule: %w", err)
	}
	if len(rules) == 0 {
		return Schedule{}, ErrPointNotFound
	}
	return Schedule{PVZID: pvzCode, Rules: rules}, nil
}

// ErrCapacityExists означает, что на это время мощность уже задана.
var ErrCapacityExists = errors.New("capacity at this time already exists")

// ListCapacity возвращает историю мощности от новых записей к старым.
func (r *Repository) ListCapacity(ctx context.Context, pvzCode string) ([]CapacityRecord, error) {
	const query = `
		SELECT COALESCE(
			jsonb_agg(jsonb_build_object(
				'id', h.id::text, 'pvz_id', p.code,
				'effective_from', h.effective_from, 'ops_per_hour', h.ops_per_hour
			) ORDER BY h.effective_from DESC) FILTER (WHERE h.id IS NOT NULL),
			'[]'::jsonb
		)
		FROM pvz AS p
		LEFT JOIN pvz_capacity_history AS h ON h.pvz_code = p.code
		WHERE p.code = $1
		GROUP BY p.code
	`

	var history []CapacityRecord
	err := r.pool.QueryRow(ctx, query, pvzCode).Scan(&history)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrPointNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("read PVZ capacity history: %w", err)
	}

	for i := range history {
		history[i].EffectiveFrom = history[i].EffectiveFrom.UTC()
	}
	return history, nil
}

// AddCapacity добавляет новое значение мощности в историю ПВЗ.
func (r *Repository) AddCapacity(ctx context.Context, record CapacityRecord) (CapacityRecord, error) {
	const query = `
		INSERT INTO pvz_capacity_history (pvz_code, effective_from, ops_per_hour)
		VALUES ($1, $2, $3)
		ON CONFLICT (pvz_code, effective_from) DO NOTHING
		RETURNING id::text, pvz_code, effective_from, ops_per_hour
	`
	var saved CapacityRecord
	err := r.pool.QueryRow(ctx, query, record.PVZID, record.EffectiveFrom, record.OpsPerHour).
		Scan(&saved.ID, &saved.PVZID, &saved.EffectiveFrom, &saved.OpsPerHour)
	if errors.Is(err, pgx.ErrNoRows) {
		return CapacityRecord{}, ErrCapacityExists
	}
	if err != nil {
		var dbErr *pgconn.PgError
		if errors.As(err, &dbErr) && dbErr.ConstraintName == "pvz_capacity_history_pvz_code_fkey" {
			return CapacityRecord{}, ErrPointNotFound
		}
		return CapacityRecord{}, fmt.Errorf("add PVZ capacity: %w", err)
	}

	saved.EffectiveFrom = saved.EffectiveFrom.UTC()
	return saved, nil
}

func (r *Repository) Update(ctx context.Context, point Point) (Point, error) {
	err := r.pool.QueryRow(ctx, `
   WITH updated AS (
    UPDATE pvz SET name=$2, address=$3, region_code=$4, closed_on=$5, latitude=$6, longitude=$7
    WHERE code=$1 RETURNING *
   )
   SELECT p.code, p.name, p.address, p.region_code, r.name, p.latitude, p.longitude, p.opened_on, p.closed_on
   FROM updated p JOIN regions r ON r.code=p.region_code
  `, point.Code, point.Name, point.Address, point.RegionCode, point.ClosedOn, point.Latitude, point.Longitude).
		Scan(&point.Code, &point.Name, &point.Address, &point.RegionCode, &point.RegionName,
			&point.Latitude, &point.Longitude, &point.OpenedOn, &point.ClosedOn)
	return point, err
}
