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

// SyncEvent описывает операцию в ответе для 1С.
type SyncEvent struct {
	OperationID string    `json:"op_id"`
	PVZID       string    `json:"pvz_id"`
	Timestamp   time.Time `json:"ts"`
	Type        string    `json:"type"`
	IsCancelled bool      `json:"is_cancelled"`
}
