package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"testing"
	"time"
)

func TestVerifyDashboardToken(t *testing.T) {
	secret := []byte("a-test-secret-that-is-at-least-32-bytes-long")
	now := time.UnixMilli(1_800_000_000_000)

	tests := []struct {
		name    string
		payload string
		secret  []byte
		valid   bool
	}{
		{
			name:    "valid dashboard token",
			payload: `{"sub":"user-123","email":"user@example.com","name":"Example User","exp":1800000001000}`,
			secret:  secret,
			valid:   true,
		},
		{
			name:    "expired token",
			payload: `{"sub":"user-123","email":"user@example.com","name":"Example User","exp":1800000000000}`,
			secret:  secret,
		},
		{
			name:    "missing user id",
			payload: `{"sub":"","email":"user@example.com","name":"Example User","exp":1800000001000}`,
			secret:  secret,
		},
		{
			name:    "short secret",
			payload: `{"sub":"user-123","email":"user@example.com","name":"Example User","exp":1800000001000}`,
			secret:  []byte("too-short"),
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			token := signTestDashboardToken(test.payload, secret)
			claims, ok := verifyDashboardToken(token, test.secret, now)
			if ok != test.valid {
				t.Fatalf("verifyDashboardToken() valid = %v, want %v", ok, test.valid)
			}
			if ok && (claims.ID != "user-123" || claims.Email != "user@example.com") {
				t.Fatalf("unexpected claims: %+v", claims)
			}
		})
	}

	t.Run("tampered signature", func(t *testing.T) {
		token := signTestDashboardToken(`{"sub":"user-123","email":"user@example.com","name":"Example User","exp":1800000001000}`, secret)
		if _, ok := verifyDashboardToken(token+"x", secret, now); ok {
			t.Fatal("expected tampered token to be rejected")
		}
	})
}

func signTestDashboardToken(payload string, secret []byte) string {
	encodedPayload := base64.RawURLEncoding.EncodeToString([]byte(payload))
	mac := hmac.New(sha256.New, secret)
	_, _ = mac.Write([]byte(encodedPayload))
	signature := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encodedPayload + "." + signature
}
