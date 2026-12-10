package operations

import "time"

// Event описывает операцию, подготовленную к записи.
type Event struct {
	ID              string
	PVZCode         string
	OccurredAt      time.Time
	Type            string
	Source          string
	IsCancelled     bool
	CreatedByUserID *int64
}
