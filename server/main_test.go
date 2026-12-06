package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCORSAllowsGoogleOAuthCallbackNavigation(t *testing.T) {
	handler := corsMiddleware(
		map[string]struct{}{"https://dashboard.example": {}},
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		}),
	)
	request := httptest.NewRequest(http.MethodGet, "/api/auth/google/callback?code=example", nil)
	request.Header.Set("Origin", "https://accounts.google.com")
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)
	if response.Code != http.StatusNoContent {
		t.Fatalf("callback status = %d, want %d", response.Code, http.StatusNoContent)
	}
}

func TestCORSRejectsUnlistedAPIOrigin(t *testing.T) {
	handler := corsMiddleware(
		map[string]struct{}{"https://dashboard.example": {}},
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		}),
	)
	request := httptest.NewRequest(http.MethodGet, "/api/me", nil)
	request.Header.Set("Origin", "https://unlisted.example")
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)
	if response.Code != http.StatusForbidden {
		t.Fatalf("unlisted origin status = %d, want %d", response.Code, http.StatusForbidden)
	}
}
