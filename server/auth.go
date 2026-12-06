package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"
	"time"
)

type dashboardClaims struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
}

type dashboardTokenPayload struct {
	Subject string `json:"sub"`
	Email   string `json:"email"`
	Name    string `json:"name"`
	Expires int64  `json:"exp"`
}

type claimsContextKey struct{}

func requireDashboardAuth(secret []byte, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		parts := strings.Fields(r.Header.Get("Authorization"))
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || len(parts[1]) > 4096 {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "valid bearer token required"})
			return
		}

		claims, ok := verifyDashboardToken(parts[1], secret, time.Now())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired bearer token"})
			return
		}

		ctx := context.WithValue(r.Context(), claimsContextKey{}, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func verifyDashboardToken(token string, secret []byte, now time.Time) (dashboardClaims, bool) {
	var empty dashboardClaims
	if len(secret) < 32 {
		return empty, false
	}

	payloadAndSignature := strings.Split(token, ".")
	if len(payloadAndSignature) != 2 || payloadAndSignature[0] == "" || payloadAndSignature[1] == "" {
		return empty, false
	}
	payloadPart, signaturePart := payloadAndSignature[0], payloadAndSignature[1]

	signature, err := base64.RawURLEncoding.DecodeString(signaturePart)
	if err != nil {
		return empty, false
	}
	mac := hmac.New(sha256.New, secret)
	_, _ = mac.Write([]byte(payloadPart))
	if !hmac.Equal(signature, mac.Sum(nil)) {
		return empty, false
	}

	payload, err := base64.RawURLEncoding.DecodeString(payloadPart)
	if err != nil {
		return empty, false
	}
	var data dashboardTokenPayload
	if err := json.Unmarshal(payload, &data); err != nil ||
		data.Subject == "" ||
		data.Email == "" ||
		data.Name == "" ||
		data.Expires <= now.UnixMilli() {
		return empty, false
	}

	return dashboardClaims{
		ID:    data.Subject,
		Email: data.Email,
		Name:  data.Name,
	}, true
}

func dashboardClaimsFromContext(ctx context.Context) (dashboardClaims, bool) {
	claims, ok := ctx.Value(claimsContextKey{}).(dashboardClaims)
	return claims, ok
}
