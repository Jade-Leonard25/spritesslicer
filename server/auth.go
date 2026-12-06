package main

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/scrypt"
	"golang.org/x/text/unicode/norm"
)

type authenticatedUser struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
}

type sessionContext struct {
	user authenticatedUser
}

type sessionContextKey struct{}

type dashboardSessionToken struct {
	User      authenticatedUser `json:"user"`
	ExpiresAt int64             `json:"expires_at"`
}

func requireSession(signingKey []byte, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		parts := strings.Fields(r.Header.Get("Authorization"))
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "valid bearer token required"})
			return
		}
		user, ok := verifyDashboardSessionToken(parts[1], signingKey, time.Now())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired bearer token"})
			return
		}

		ctx := context.WithValue(r.Context(), sessionContextKey{}, sessionContext{
			user: user,
		})
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func optionalSession(signingKey []byte, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := strings.TrimSpace(r.Header.Get("Authorization"))
		if header == "" {
			next.ServeHTTP(w, r)
			return
		}
		parts := strings.Fields(header)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired bearer token"})
			return
		}
		user, ok := verifyDashboardSessionToken(parts[1], signingKey, time.Now())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired bearer token"})
			return
		}
		ctx := context.WithValue(r.Context(), sessionContextKey{}, sessionContext{user: user})
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func newDashboardSessionToken(user authenticatedUser, signingKey []byte, expiresAt time.Time) (string, error) {
	payload, err := json.Marshal(dashboardSessionToken{
		User:      user,
		ExpiresAt: expiresAt.Unix(),
	})
	if err != nil {
		return "", err
	}

	encodedPayload := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, signingKey)
	if _, err := mac.Write([]byte(encodedPayload)); err != nil {
		return "", err
	}
	signature := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encodedPayload + "." + signature, nil
}

func verifyDashboardSessionToken(token string, signingKey []byte, now time.Time) (authenticatedUser, bool) {
	var empty authenticatedUser
	if len(token) > 4096 {
		return empty, false
	}
	encodedPayload, encodedSignature, ok := strings.Cut(token, ".")
	if !ok || encodedPayload == "" || encodedSignature == "" || strings.Contains(encodedSignature, ".") {
		return empty, false
	}

	signature, err := base64.RawURLEncoding.DecodeString(encodedSignature)
	if err != nil {
		return empty, false
	}
	mac := hmac.New(sha256.New, signingKey)
	if _, err := mac.Write([]byte(encodedPayload)); err != nil {
		return empty, false
	}
	if !hmac.Equal(signature, mac.Sum(nil)) {
		return empty, false
	}

	payload, err := base64.RawURLEncoding.DecodeString(encodedPayload)
	if err != nil {
		return empty, false
	}
	var session dashboardSessionToken
	if err := json.Unmarshal(payload, &session); err != nil ||
		session.ExpiresAt <= now.Unix() ||
		session.User.ID == "" ||
		!isValidEmail(session.User.Email) ||
		strings.TrimSpace(session.User.Name) == "" {
		return empty, false
	}
	return session.User, true
}

func hashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	saltText := hex.EncodeToString(salt)
	key, err := scrypt.Key([]byte(norm.NFKC.String(password)), []byte(saltText), 1<<14, 16, 1, 64)
	if err != nil {
		return "", err
	}
	return saltText + ":" + hex.EncodeToString(key), nil
}

func verifyPassword(hash, password string) bool {
	salt, expectedHex, ok := strings.Cut(hash, ":")
	if !ok || salt == "" || expectedHex == "" || strings.Contains(expectedHex, ":") {
		return false
	}
	expected, err := hex.DecodeString(expectedHex)
	if err != nil || len(expected) != 64 {
		return false
	}
	actual, err := scrypt.Key([]byte(norm.NFKC.String(password)), []byte(salt), 1<<14, 16, 1, 64)
	if err != nil {
		return false
	}
	return subtle.ConstantTimeCompare(actual, expected) == 1
}

func newOpaqueToken() (string, error) {
	value := make([]byte, 32)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(value), nil
}

func hashOpaqueToken(token string) string {
	digest := sha256.Sum256([]byte(token))
	return hex.EncodeToString(digest[:])
}

func dashboardClaimsFromContext(ctx context.Context) (authenticatedUser, bool) {
	session, ok := ctx.Value(sessionContextKey{}).(sessionContext)
	return session.user, ok
}

func currentUserHandler(w http.ResponseWriter, r *http.Request) {
	user, ok := dashboardClaimsFromContext(r.Context())
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]authenticatedUser{"user": user})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, destination any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(destination); err != nil {
		return err
	}
	var extra any
	if err := decoder.Decode(&extra); err == nil {
		return errors.New("request must contain one JSON value")
	} else if !errors.Is(err, io.EOF) {
		return err
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		log.Printf("write JSON response: %v", err)
	}
}

func randomID() (string, error) {
	value := make([]byte, 24)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(value), nil
}

func isValidState(state string) bool {
	if len(state) < 16 || len(state) > 128 {
		return false
	}
	for _, character := range state {
		if !((character >= 'a' && character <= 'z') ||
			(character >= 'A' && character <= 'Z') ||
			(character >= '0' && character <= '9') ||
			character == '-' || character == '_') {
			return false
		}
	}
	return true
}

func isValidEmail(email string) bool {
	if email == "" || len(email) > 254 || strings.ContainsAny(email, "\r\n\t ") {
		return false
	}
	address, err := mail.ParseAddress(email)
	return err == nil && address.Address == email
}

func decodeToken(token string) ([]byte, bool) {
	value, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(value) != 32 {
		return nil, false
	}
	return value, true
}

func validateCredentialInput(name, email, password string, signup bool) bool {
	passwordLength := utf8.RuneCountInString(password)
	if !isValidEmail(email) || passwordLength < 8 || passwordLength > 128 {
		return false
	}
	return !signup || (strings.TrimSpace(name) != "" && len([]rune(strings.TrimSpace(name))) <= 100)
}
