package auth

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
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
