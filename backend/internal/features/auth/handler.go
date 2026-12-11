package auth

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"time"
)

const sessionCookieName = "pvz_session"

// loginRequest описывает данные для входа.
type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// LoginHandler проверяет учётные данные и выдаёт cookie сессии.
func LoginHandler(service *Service, secureCookie bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writeAuthError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
		decoder := json.NewDecoder(r.Body)

		var request loginRequest
		if err := decoder.Decode(&request); err != nil {
			writeAuthError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
			return
		}
		if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
			writeAuthError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
			return
		}

		token, expiresAt, err := service.Login(r.Context(), request.Email, request.Password)
		if errors.Is(err, ErrInvalidCredentials) {
			writeAuthError(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "invalid email or password")
			return
		}
		if err != nil {
			writeAuthError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to log in")
			return
		}

		http.SetCookie(w, &http.Cookie{
			Name:     sessionCookieName,
			Value:    token,
			Path:     "/",
			Expires:  expiresAt,
			HttpOnly: true,
			Secure:   secureCookie,
			SameSite: http.SameSiteLaxMode,
		})
		w.WriteHeader(http.StatusNoContent)
	}
}

// writeAuthError отправляет ошибку входа в формате API.
func writeAuthError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"code": code, "message": message})
}

// currentUserResponse описывает данные сотрудника для фронтенда.
type currentUserResponse struct {
	ID         int64   `json:"id"`
	FullName   string  `json:"full_name"`
	Email      string  `json:"email"`
	Role       string  `json:"role"`
	PVZCode    *string `json:"pvz_code"`
	RegionCode *string `json:"region_code"`
}

// CurrentUserHandler возвращает сотрудника по cookie действующей сессии.
func CurrentUserHandler(service *Service) http.HandlerFunc {
	return RequireUser(service, func(w http.ResponseWriter, _ *http.Request, user User) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(currentUserResponse{
			ID:         user.ID,
			FullName:   user.FullName,
			Email:      user.Email,
			Role:       user.Role,
			PVZCode:    user.PVZCode,
			RegionCode: user.RegionCode,
		})
	})
}

// LogoutHandler завершает сессию и очищает cookie.
func LogoutHandler(service *Service, secureCookie bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(sessionCookieName)
		if err != nil {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		if err := service.Logout(r.Context(), cookie.Value); err != nil {
			writeAuthError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to log out")
			return
		}

		http.SetCookie(w, &http.Cookie{
			Name:     sessionCookieName,
			Path:     "/",
			MaxAge:   -1,
			HttpOnly: true,
			Secure:   secureCookie,
			SameSite: http.SameSiteLaxMode,
		})
		w.WriteHeader(http.StatusNoContent)
	}
}

// RequireUser проверяет сессию и передаёт пользователя защищённому обработчику.
func RequireUser(
	service *Service,
	next func(http.ResponseWriter, *http.Request, User),
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")

		cookie, err := r.Cookie(sessionCookieName)
		if err != nil {
			writeAuthError(w, http.StatusUnauthorized, "UNAUTHORIZED", "login required")
			return
		}

		user, err := service.UserFromSession(r.Context(), cookie.Value)
		if errors.Is(err, ErrInvalidSession) {
			writeAuthError(w, http.StatusUnauthorized, "UNAUTHORIZED", "login required")
			return
		}
		if err != nil {
			writeAuthError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to get current user")
			return
		}

		next(w, r, user)
	}
}

// issueInvitationRequest содержит параметры приглашения, заданные администратором.
type issueInvitationRequest struct {
	Email      string  `json:"email"`
	Role       string  `json:"role"`
	PVZCode    *string `json:"pvz_code"`
	RegionCode *string `json:"region_code"`
}

// issueInvitationResponse содержит одноразовый код и срок его действия.
type issueInvitationResponse struct {
	ID        int64     `json:"id"`
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expires_at"`
}

// IssueInvitationHandler выпускает приглашение от имени текущего пользователя.
func IssueInvitationHandler(service *Service) func(http.ResponseWriter, *http.Request, User) {
	return func(w http.ResponseWriter, r *http.Request, user User) {
		var request issueInvitationRequest
		if !readInvitationJSON(w, r, &request) {
			return
		}

		issued, err := service.IssueInvitation(r.Context(), user, Invitation{
			Email:      request.Email,
			Role:       request.Role,
			PVZCode:    request.PVZCode,
			RegionCode: request.RegionCode,
		})
		switch {
		case errors.Is(err, ErrInvitationForbidden):
			writeAuthError(w, http.StatusForbidden, "FORBIDDEN", err.Error())
		case errors.Is(err, ErrInvalidInvitationDetails):
			writeAuthError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case errors.Is(err, ErrInvitationEmailTaken):
			writeAuthError(w, http.StatusConflict, "EMAIL_ALREADY_REGISTERED", err.Error())
		case err != nil:
			writeAuthError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to issue invitation")
		default:
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(issueInvitationResponse{
				ID: issued.ID, Token: issued.Token, ExpiresAt: issued.ExpiresAt,
			})
		}
	}
}

// registerByInvitationRequest содержит код, имя и пароль нового сотрудника.
type registerByInvitationRequest struct {
	Token    string `json:"token"`
	FullName string `json:"full_name"`
	Password string `json:"password"`
}

// RegisterByInvitationHandler создаёт учётную запись по приглашению.
func RegisterByInvitationHandler(service *Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request registerByInvitationRequest
		if !readInvitationJSON(w, r, &request) {
			return
		}

		userID, err := service.RegisterByInvitation(r.Context(), request.Token, request.FullName, request.Password)
		switch {
		case errors.Is(err, ErrInvalidInvitation):
			writeAuthError(w, http.StatusBadRequest, "INVALID_INVITATION", err.Error())
		case errors.Is(err, ErrInvalidRegistration):
			writeAuthError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		case err != nil:
			writeAuthError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to register by invitation")
		default:
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(map[string]int64{"user_id": userID})
		}
	}
}

// readInvitationJSON читает один JSON-объект с известными полями.
func readInvitationJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		writeAuthError(w, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "expected application/json")
		return false
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()

	if err := decoder.Decode(dst); err != nil {
		writeAuthError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON body")
		return false
	}
	if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
		writeAuthError(w, http.StatusBadRequest, "VALIDATION_ERROR", "expected a single JSON object")
		return false
	}
	return true
}
