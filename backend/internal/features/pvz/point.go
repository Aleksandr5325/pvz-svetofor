// Package pvz читает справочник пунктов выдачи для списка и карты.
package pvz

import "time"

// Point описывает пункт выдачи, его регион, координаты и период работы.
type Point struct {
	Code       string
	Name       string
	Address    string
	RegionCode string
	RegionName string
	Latitude   *float64
	Longitude  *float64
	OpenedOn   time.Time
	ClosedOn   *time.Time
}

// ScheduleRule описывает рабочий интервал или выходной одного дня.
type ScheduleRule struct {
	DayOfWeek int    `json:"day_of_week"`
	OpenTime  string `json:"open_time"`
	CloseTime string `json:"close_time"`
	IsDayOff  bool   `json:"is_day_off"`
}

// Schedule содержит недельный график одного ПВЗ.
type Schedule struct {
	PVZID string         `json:"pvz_id"`
	Rules []ScheduleRule `json:"rules"`
}

// CapacityRecord описывает значение мощности, действующее с указанного времени.
type CapacityRecord struct {
	ID            string    `json:"id"`
	PVZID         string    `json:"pvz_id"`
	EffectiveFrom time.Time `json:"effective_from"`
	OpsPerHour    int32     `json:"ops_per_hour"`
}
