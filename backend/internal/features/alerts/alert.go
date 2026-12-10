package alerts

import "time"

// Alert описывает оповещение о достижении порога загрузки.
type Alert struct {
	ID                     int64
	PVZCode                string
	HourStart              time.Time
	Threshold              int16
	CreatedAt              time.Time
	AcknowledgedAt         *time.Time
	AcknowledgedByUserID   *int64
	AcknowledgementComment *string
}
