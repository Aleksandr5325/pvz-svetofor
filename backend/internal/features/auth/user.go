// Package auth реализует вход пользователей и проверку доступа.
package auth

// User описывает учётную запись сотрудника и её область доступа.
type User struct {
	ID           int64
	FullName     string
	Email        string
	Role         string
	PVZCode      *string
	RegionCode   *string
	IsActive     bool
	passwordHash string
}
