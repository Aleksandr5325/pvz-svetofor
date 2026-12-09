// Package overload хранит меры супервайзеров по перегрузке ПВЗ.
package overload

import (
	"errors"
	"time"
)

// ErrActionAlreadyPlanned означает, что на этот ПВЗ и час уже сохранена мера.
var ErrActionAlreadyPlanned = errors.New("overload action already planned")

// Action описывает меру по перегрузке одного ПВЗ за конкретный час.
type Action struct {
	PVZCode         string
	HourStart       time.Time
	Measure         string
	PlannedByUserID int64
	PlannedAt       time.Time
}
