package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"

	"github.com/Aleksandr5325/pvz-svetofor/backend/internal/core/mailer"
)

// ErrInvalidCredentials означает, что по этим данным войти нельзя.
var ErrInvalidCredentials = errors.New("invalid email or password")

// ErrInvalidSession означает, что действующая сессия не найдена.
var ErrInvalidSession = errors.New("invalid or expired session")

// ErrPVZAccessDenied означает, что сотруднику недоступны данные ПВЗ.
var ErrPVZAccessDenied = errors.New("PVZ access denied")

// Service проверяет учётные данные и управляет приглашениями.
type Service struct {
	repository        *Repository
	inviteTokenCipher *mailer.InviteTokenCipher
}

// NewService создаёт сервис входа и приглашений.
func NewService(repository *Repository, inviteTokenCipher *mailer.InviteTokenCipher) *Service {
	return &Service{repository: repository, inviteTokenCipher: inviteTokenCipher}
}

// Authenticate возвращает активного пользователя при верном пароле.
func (s *Service) Authenticate(ctx context.Context, email, password string) (User, error) {
	if len(password) == 0 || len(password) > 72 {
		return User{}, ErrInvalidCredentials
	}

	user, found, err := s.repository.FindByEmail(ctx, email)
	if err != nil {
		return User{}, err
	}
	if !found || !user.IsActive {
		return User{}, ErrInvalidCredentials
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.passwordHash), []byte(password))
	if errors.Is(err, bcrypt.ErrMismatchedHashAndPassword) {
		return User{}, ErrInvalidCredentials
	}
	if err != nil {
		return User{}, fmt.Errorf("verify password hash: %w", err)
	}

	return user, nil
}

// Login проверяет учётные данные и возвращает токен новой сессии.
func (s *Service) Login(
	ctx context.Context, email, password string,
) (token string, expiresAt time.Time, err error) {
	user, err := s.Authenticate(ctx, email, password)
	if err != nil {
		return "", time.Time{}, err
	}

	var randomBytes [32]byte
	rand.Read(randomBytes[:])

	token = base64.RawURLEncoding.EncodeToString(randomBytes[:])
	tokenHash := sha256.Sum256([]byte(token))
	expiresAt = time.Now().Add(24 * time.Hour)

	if err := s.repository.CreateSession(ctx, user.ID, tokenHash[:], expiresAt); err != nil {
		return "", time.Time{}, err
	}

	return token, expiresAt, nil
}

// UserFromSession возвращает пользователя по токену действующей сессии.
func (s *Service) UserFromSession(ctx context.Context, token string) (User, error) {
	if token == "" {
		return User{}, ErrInvalidSession
	}

	tokenHash := sha256.Sum256([]byte(token))
	user, found, err := s.repository.FindBySessionHash(ctx, tokenHash[:])
	if err != nil {
		return User{}, err
	}
	if !found {
		return User{}, ErrInvalidSession
	}

	return user, nil
}

// Logout завершает сессию по её токену.
func (s *Service) Logout(ctx context.Context, token string) error {
	if token == "" {
		return nil
	}

	tokenHash := sha256.Sum256([]byte(token))
	return s.repository.DeleteSession(ctx, tokenHash[:])
}

// CanViewPVZ проверяет, может ли сотрудник смотреть данные указанного ПВЗ.
func (s *Service) CanViewPVZ(ctx context.Context, user User, pvzCode string) (bool, error) {
	if !user.IsActive || pvzCode == "" {
		return false, nil
	}

	switch user.Role {
	case "operator":
		return user.PVZCode != nil && *user.PVZCode == pvzCode, nil
	case "supervisor":
		if user.RegionCode == nil {
			return false, nil
		}
		return s.repository.PVZInRegion(ctx, pvzCode, *user.RegionCode)
	case "analyst":
		return true, nil
	default:
		return false, nil
	}
}

// VisiblePVZCodes возвращает коды ПВЗ, доступных сотруднику в выбранном регионе.
func (s *Service) VisiblePVZCodes(
	ctx context.Context, user User, regionCode string,
) ([]string, error) {
	if !user.IsActive {
		return nil, ErrPVZAccessDenied
	}

	var pvzCode string
	switch user.Role {
	case "operator":
		if user.PVZCode == nil || *user.PVZCode == "" {
			return nil, ErrPVZAccessDenied
		}
		pvzCode = *user.PVZCode
	case "supervisor":
		if user.RegionCode == nil || *user.RegionCode == "" {
			return nil, ErrPVZAccessDenied
		}
		if regionCode != "" && regionCode != *user.RegionCode {
			return nil, nil
		}
		regionCode = *user.RegionCode
	case "analyst":
		// Аналитик может выбрать любой регион.

	default:
		return nil, ErrPVZAccessDenied
	}

	return s.repository.listPVZCodes(ctx, pvzCode, regionCode)
}

// ErrInvitationForbidden означает, что приглашение может выпускать только активный администратор.
var ErrInvitationForbidden = errors.New("only an active admin can issue invitations")

// ErrInvalidInvitationDetails означает, что email, роль или привязка указаны неверно.
var ErrInvalidInvitationDetails = errors.New("invalid email, role or access scope")

// ErrInvitationEmailTaken означает, что этот email уже принадлежит пользователю.
var ErrInvitationEmailTaken = errors.New("email already registered")

// ErrInvalidRegistration означает, что имя или пароль не прошли проверку.
var ErrInvalidRegistration = errors.New("name is required and password must contain at least 8 characters and at most 72 bytes")

// IssuedInvitation содержит код и данные, которые нужны после выпуска приглашения.
type IssuedInvitation struct {
	ID        int64
	Token     string
	ExpiresAt time.Time
}

// IssueInvitation проверяет права администратора и выпускает код на 24 часа.
func (s *Service) IssueInvitation(
	ctx context.Context, actor User, invitation Invitation,
) (IssuedInvitation, error) {
	if !actor.IsActive || actor.Role != "admin" {
		return IssuedInvitation{}, ErrInvitationForbidden
	}

	invitation.Email = strings.ToLower(strings.TrimSpace(invitation.Email))
	address, err := mail.ParseAddress(invitation.Email)
	if err != nil || address.Address != invitation.Email || !validInvitationScope(invitation) {
		return IssuedInvitation{}, ErrInvalidInvitationDetails
	}

	_, found, err := s.repository.FindByEmail(ctx, invitation.Email)
	if err != nil {
		return IssuedInvitation{}, err
	}
	if found {
		return IssuedInvitation{}, ErrInvitationEmailTaken
	}

	var randomBytes [32]byte
	rand.Read(randomBytes[:])
	token := base64.RawURLEncoding.EncodeToString(randomBytes[:])
	tokenHash := sha256.Sum256([]byte(token))
	invitation.ExpiresAt = time.Now().Add(24 * time.Hour)

	var encryptedToken []byte
	if s.inviteTokenCipher != nil {
		encryptedToken = s.inviteTokenCipher.Seal(token, invitation.Email)
	}

	id, err := s.repository.CreateInvitation(ctx, invitation, tokenHash[:], actor.ID, encryptedToken)
	if err != nil {
		return IssuedInvitation{}, err
	}

	return IssuedInvitation{ID: id, Token: token, ExpiresAt: invitation.ExpiresAt}, nil
}

// RegisterByInvitation проверяет код и создаёт сотрудника с хэшем пароля.
func (s *Service) RegisterByInvitation(
	ctx context.Context, token, fullName, password string,
) (int64, error) {
	if len(token) != base64.RawURLEncoding.EncodedLen(32) {
		return 0, ErrInvalidInvitation
	}

	fullName = strings.TrimSpace(fullName)
	if fullName == "" || utf8.RuneCountInString(password) < 8 || len(password) > 72 {
		return 0, ErrInvalidRegistration
	}

	tokenHash := sha256.Sum256([]byte(token))
	active, err := s.repository.isInvitationActive(ctx, tokenHash[:])
	if err != nil {
		return 0, err
	}
	if !active {
		return 0, ErrInvalidInvitation
	}

	passwordHash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return 0, fmt.Errorf("hash registration password: %w", err)
	}

	return s.repository.AcceptInvitation(ctx, tokenHash[:], fullName, string(passwordHash))
}

// validInvitationScope проверяет сочетание роли и области доступа.
func validInvitationScope(invitation Invitation) bool {
	switch invitation.Role {
	case "operator":
		return invitation.PVZCode != nil && *invitation.PVZCode != "" && invitation.RegionCode == nil
	case "supervisor":
		return invitation.PVZCode == nil && invitation.RegionCode != nil && *invitation.RegionCode != ""
	case "analyst":
		return invitation.PVZCode == nil && invitation.RegionCode == nil
	default:
		return false
	}
}
